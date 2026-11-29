// Task 7.3 (required): where alerts come from. The network function is never called in Demo_Mode or
// in Simulation, is called once per ZIP inside the cache window in live mode, and a failure is
// never reported as "no alerts". No test calls a real network: `fetchAlerts` is a recording fake.
import { MemoryStore, TestClock } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { blackoutConfig } from '../src/app.config.ts';
import { createBlackoutLine } from '../src/index.ts';
import { keys } from '../src/keys.ts';
import { getAlerts, type SourcesDeps } from '../src/sources.ts';
import { locateZipFromTable } from '../src/zip.ts';
import { FakeSms, FaultyStore, fakeFetch, recordingLogger, say, START_MS } from './helpers.ts';

const HOUR = 3_600_000;
const MIN = 60_000;
const PHONE = '+12025550123';

/** One NWS alert as api.weather.gov writes it. `endsInMs` is relative to now. */
function feature(now: number, over: Record<string, unknown> = {}, endsInMs = 3 * HOUR) {
  return {
    id: 'https://api.weather.gov/alerts/test',
    type: 'Feature',
    properties: {
      id: `urn:test:${endsInMs}`,
      event: 'Flash Flood Warning',
      status: 'Actual',
      messageType: 'Alert',
      severity: 'Severe',
      instruction: 'Move to higher ground now.',
      areaDesc: 'Test County',
      expires: new Date(now + endsInMs).toISOString(),
      ...over,
    },
  };
}
const collection = (features: unknown[]) => ({ type: 'FeatureCollection', features });

function rig(answer: () => unknown, over: Partial<SourcesDeps> = {}) {
  const store = new FaultyStore();
  const clock = new TestClock(START_MS);
  const f = fakeFetch(answer);
  const deps: SourcesDeps = {
    store,
    clock,
    fetchAlerts: f.fn,
    locateZip: locateZipFromTable,
    demo: false,
    config: blackoutConfig,
    ...over,
  };
  return { deps, store, clock, fetch: f };
}

describe('Demo_Mode never calls fetchAlerts', () => {
  it('answers from the demo feed for every ZIP, even when a fetch function is given', async () => {
    const { deps, fetch } = rig(() => collection([]), { demo: true });
    const withAlerts = await getAlerts(deps, '77002', false);
    expect(withAlerts.kind).toBe('alerts');
    if (withAlerts.kind === 'alerts') {
      expect(withAlerts.source).toBe('demo');
      expect(withAlerts.alerts).toHaveLength(2);
    }
    expect(await getAlerts(deps, '80202', false)).toEqual({ kind: 'none', source: 'demo' });
    expect(await getAlerts(deps, '33130', false)).toEqual({ kind: 'none', source: 'demo' }); // in the table, no demo alerts
    expect(await getAlerts(deps, '99999', false)).toEqual({ kind: 'unknown_zip' }); // not in the table
    expect(fetch.calls).toHaveLength(0);
  });

  it('the whole app stays offline in Demo_Mode: ZIPs, NEXT, SHELTER and a failing fetch function', async () => {
    const fetch = fakeFetch(() => {
      throw new Error('must not be called');
    });
    const app = createBlackoutLine({
      store: new MemoryStore(),
      clock: new TestClock(START_MS),
      sms: new FakeSms(),
      logger: recordingLogger(),
      fetchAlerts: fetch.fn,
      demo: true,
    });
    for (const text of ['77002', 'NEXT', '80202', '99999', 'SHELTER', 'ALERTS']) {
      const reply = await say(app, text, 'sms', PHONE);
      expect(reply, text).not.toContain('Could not check alerts');
    }
    expect(await say(app, '77002', 'sms', PHONE)).toContain('Source: DEMO data, not live NWS.');
    expect(fetch.calls).toHaveLength(0);
  });

  it('demo defaults to true only when no fetchAlerts is given', async () => {
    const offline = createBlackoutLine({ store: new MemoryStore(), clock: new TestClock(START_MS), logger: recordingLogger() });
    expect(await say(offline, '77002', 'sms', PHONE)).toContain('Source: DEMO data, not live NWS.');

    const fetch = fakeFetch(() => collection([feature(START_MS)]));
    const live = createBlackoutLine({
      store: new MemoryStore(),
      clock: new TestClock(START_MS),
      logger: recordingLogger(),
      fetchAlerts: fetch.fn,
    });
    const reply = await say(live, '77002', 'sms', PHONE);
    expect(reply).toContain('Source: US National Weather Service.');
    expect(fetch.calls).toHaveLength(1);
  });
});

describe('Simulation never calls fetchAlerts', () => {
  it('serves the fictional storm for any ZIP, with no lookup, no cache and no network', async () => {
    const { deps, fetch, store } = rig(() => collection([feature(START_MS)]), {
      locateZip: () => {
        throw new Error('Simulation must not look the ZIP up');
      },
    });
    for (const zip of ['77002', '99999', '00000']) {
      const result = await getAlerts(deps, zip, true);
      expect(result.kind).toBe('alerts');
      if (result.kind === 'alerts') expect(result.source).toBe('simulation');
    }
    expect(fetch.calls).toHaveLength(0);
    expect(await store.read(keys.cache('77002'))).toBeUndefined();
  });

  it('stays offline through the app, in live mode, for ZIPs, NEXT and SHELTER', async () => {
    const fetch = fakeFetch(() => collection([feature(START_MS)]));
    const app = createBlackoutLine({
      store: new MemoryStore(),
      clock: new TestClock(START_MS),
      sms: new FakeSms(),
      logger: recordingLogger(),
      fetchAlerts: fetch.fn,
      demo: false,
    });
    await say(app, 'SIMULATE', 'sms', PHONE);
    for (const text of ['77002', 'NEXT', '99999', 'SHELTER']) await say(app, text, 'sms', PHONE);
    expect(fetch.calls).toHaveLength(0);
  });
});

describe('live mode', () => {
  it('calls fetchAlerts once per ZIP inside the cache window, with the generic User-Agent and a point', async () => {
    const { deps, fetch, clock } = rig(() => collection([feature(START_MS)]));
    const first = await getAlerts(deps, '77002', false);
    expect(first.kind).toBe('alerts');
    if (first.kind === 'alerts') expect(first.source).toBe('live');
    await getAlerts(deps, '77002', false);
    clock.advance(blackoutConfig.limits.cacheMs - 1);
    await getAlerts(deps, '77002', false);
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0]?.opts).toEqual({ userAgent: blackoutConfig.userAgent, timeoutMs: 8000 });
    expect(fetch.calls[0]?.point).toEqual({ lat: 29.76, lon: -95.37 });

    // A different ZIP is a different request. After the window, the same ZIP is asked again.
    await getAlerts(deps, '33130', false);
    expect(fetch.calls).toHaveLength(2);
    clock.advance(2);
    await getAlerts(deps, '77002', false);
    expect(fetch.calls).toHaveLength(3);
  });

  it('sends the endpoint only a point with at most 2 decimals: no ZIP, no phone number', async () => {
    const { deps, fetch } = rig(() => collection([]), { locateZip: () => ({ lat: 29.7612345, lon: -95.3789012, state: 'TX' }) });
    await getAlerts(deps, '77002', false);
    expect(fetch.calls[0]?.point).toEqual({ lat: 29.76, lon: -95.38 });
    const sent = JSON.stringify(fetch.calls);
    expect(sent).not.toContain('77002');
    expect(sent).not.toMatch(/\+\d{6,}/);
    expect(blackoutConfig.userAgent).not.toContain('@');
  });

  it('a ZIP that is not covered is reported as not covered, and nothing is fetched', async () => {
    const { deps, fetch } = rig(() => collection([]));
    expect(await getAlerts(deps, '99999', false)).toEqual({ kind: 'unknown_zip' });
    expect(fetch.calls).toHaveLength(0);
  });

  it('a response with no alerts is "none" (and cached), not a failure', async () => {
    const { deps, fetch } = rig(() => collection([]));
    expect(await getAlerts(deps, '77002', false)).toEqual({ kind: 'none', source: 'live' });
    expect(await getAlerts(deps, '77002', false)).toEqual({ kind: 'none', source: 'live' });
    expect(fetch.calls).toHaveLength(1);
  });

  it('drops tests, exercises, cancellations and expired alerts, and keeps the rest', async () => {
    const { deps } = rig(() =>
      collection([
        feature(START_MS, { status: 'Test' }),
        feature(START_MS, { status: 'Exercise' }),
        feature(START_MS, { messageType: 'Cancel' }),
        feature(START_MS, { event: 'Old Warning' }, -HOUR),
        feature(START_MS, { event: 'Real Warning', id: 'urn:real' }),
      ]),
    );
    const result = await getAlerts(deps, '77002', false);
    expect(result.kind).toBe('alerts');
    if (result.kind === 'alerts') expect(result.alerts.map((a) => a.event)).toEqual(['Real Warning']);
  });

  it('a feature that fails validation is skipped, and the valid ones are still shown', async () => {
    const { deps } = rig(() => collection([42, { properties: {} }, feature(START_MS, { event: 'Good Warning' })]));
    const result = await getAlerts(deps, '77002', false);
    expect(result.kind).toBe('alerts');
    if (result.kind === 'alerts') expect(result.alerts.map((a) => a.event)).toEqual(['Good Warning']);
  });

  it('a cache that cannot be written does not hide an alert', async () => {
    const { deps, store } = rig(() => collection([feature(START_MS)]));
    store.failWritesWithPrefix = 'bl:cache:';
    expect((await getAlerts(deps, '77002', false)).kind).toBe('alerts');
  });
});

describe('a failed check is never "no alerts"', () => {
  const failures: [string, () => unknown][] = [
    ['the call rejects', () => { throw new Error('timeout'); }],
    ['an empty object', () => ({})],
    ['null', () => null],
    ['no features array', () => ({ type: 'FeatureCollection' })],
    ['features is not an array', () => ({ features: 'nope' })],
    ['every feature is invalid', () => ({ features: [1, 2, { properties: {} }] })],
  ];

  it.each(failures)('%s: unavailable when there is nothing cached', async (_label, answer) => {
    const { deps } = rig(answer);
    expect(await getAlerts(deps, '77002', false)).toEqual({ kind: 'unavailable' });
  });

  it('without a fetchAlerts function in live mode it is unavailable', async () => {
    const { deps } = rig(() => collection([]));
    const noFetch: SourcesDeps = { ...deps };
    delete (noFetch as { fetchAlerts?: unknown }).fetchAlerts;
    expect(await getAlerts(noFetch, '77002', false)).toEqual({ kind: 'unavailable' });
  });

  it.each(failures)('%s: shows the cache with its age when it is at most 15 minutes old', async (_label, answer) => {
    let current: () => unknown = () => collection([feature(START_MS, { event: 'Cached Warning' })]);
    const { deps, clock, fetch } = rig(() => current());
    await getAlerts(deps, '77002', false); // fills the cache
    current = answer;
    clock.advance(3 * MIN);
    const result = await getAlerts(deps, '77002', false);
    expect(fetch.calls).toHaveLength(2);
    expect(result.kind).toBe('alerts');
    if (result.kind === 'alerts') {
      expect(result.ageMs).toBe(3 * MIN);
      expect(result.alerts[0]?.event).toBe('Cached Warning');
    }
    // The limit is 15 minutes, inclusive. Past it, nothing old is shown.
    clock.advance(12 * MIN);
    const atLimit = await getAlerts(deps, '77002', false);
    expect(atLimit.kind).toBe('alerts');
    clock.advance(1);
    expect(await getAlerts(deps, '77002', false)).toEqual({ kind: 'unavailable' });
  });

  it('through the app: the reply says it could not check, tells people to follow officials, and never says "no alerts"', async () => {
    const fetch = fakeFetch(() => {
      throw new Error('down');
    });
    const app = createBlackoutLine({
      store: new MemoryStore(),
      clock: new TestClock(START_MS),
      logger: recordingLogger(),
      fetchAlerts: fetch.fn,
      demo: false,
    });
    for (const channel of ['sms', 'ussd'] as const) {
      const reply = await say(app, '77002', channel, channel === 'sms' ? PHONE : '+12025550199');
      expect(reply, channel).toContain('Could not check alerts for 77002');
      expect(reply, channel).toContain('Follow official instructions.');
      expect(reply, channel).not.toMatch(/no active alerts|no alerts/i);
      if (channel === 'ussd') expect(reply.length).toBeLessThanOrEqual(140);
    }
  });

  it('through the app: a stale answer states its age', async () => {
    let fail = false;
    const fetch = fakeFetch(() => {
      if (fail) throw new Error('down');
      return collection([feature(START_MS)]);
    });
    const clock = new TestClock(START_MS);
    const app = createBlackoutLine({
      store: new MemoryStore(),
      clock,
      logger: recordingLogger(),
      fetchAlerts: fetch.fn,
      demo: false,
    });
    await say(app, '77002', 'sms', PHONE);
    fail = true;
    clock.advance(4 * MIN);
    const reply = await say(app, '77002', 'sms', PHONE);
    expect(reply).toContain('Move to higher ground now.');
    expect(reply).toContain('Checked 4 min ago.');
  });
});
