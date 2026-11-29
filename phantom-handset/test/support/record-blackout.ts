/**
 * Records the scripted Blackout Line demo from the REAL app.
 *
 * The conversation below is sent through the real handler (the same code the live server runs),
 * with the built-in fake number, a fixed clock and an empty in-memory store. What the app says
 * becomes the fixture, so the scripted demo shows exactly what the real app says. Nothing here is
 * typed by hand except the messages that are sent and the pauses between steps.
 *
 * Deterministic: a fixed clock, a fixed number, and no random input. Trace times are not recorded
 * (the clock is frozen): `at` is the event's position, 20 ms apart, and `durationMs` is dropped.
 *
 * The fixture is DEMO data: Blackout Line runs on its fictional demo feed here, with no network,
 * so every alert and shelter reply says DEMO in its own text.
 *
 * Re-record with:  pnpm fixtures:record
 */
import { MemoryStore, TestClock } from '@ghostline/kit';
import type { HandsetTraceEvent, ServerConfig } from '../../shared/api.ts';
import { createHandler } from '../../server/handler.ts';
import { RecordingSms } from '../../server/recording-sms.ts';
import { createDeps } from '../../server/wire.ts';
import { handsetConfig } from '../../src/config/handset-config.ts';
import type { Fixture, FixtureStep } from '../../src/fixtures/schema.ts';

export const BLACKOUT_FIXTURE_PATH = 'src/fixtures/blackout-line-demo.json';

interface Scripted {
  kind: 'ussd' | 'sms';
  /** What the fixture matches. For the dial it is the code, as the scripted transport sends it. */
  input: string;
  /** What the live handset sends for it (a bare dial sends the app's open text). */
  send: string;
  /** Pause before the reply, so the demo does not feel instant. Pacing only. */
  delayMs: number;
}

const OPEN = handsetConfig.apps.find((a) => a.id === 'blackout-line')?.ussdOpenText ?? 'MENU';

/**
 * One USSD session, then SMS. The inputs are unique per kind, because the scripted transport
 * matches the first step with the same input. Order matters: each reply is what the live app
 * says at that point in this conversation.
 */
export const SCRIPT: readonly Scripted[] = [
  { kind: 'ussd', input: '*385#', send: OPEN, delayMs: 300 },
  { kind: 'ussd', input: '1', send: '1', delayMs: 500 },
  { kind: 'ussd', input: '77002', send: '77002', delayMs: 800 },
  { kind: 'ussd', input: '2', send: '2', delayMs: 600 },
  { kind: 'ussd', input: '3', send: '3', delayMs: 700 },
  { kind: 'ussd', input: '0', send: '0', delayMs: 250 },
  { kind: 'ussd', input: '00', send: '00', delayMs: 250 },
  { kind: 'sms', input: 'alerts', send: 'alerts', delayMs: 800 },
  { kind: 'sms', input: 'shelter', send: 'shelter', delayMs: 600 },
  { kind: 'sms', input: 'ok', send: 'ok', delayMs: 800 },
  { kind: 'sms', input: 'help', send: 'help', delayMs: 800 },
  { kind: 'sms', input: 'simulate', send: 'simulate', delayMs: 500 },
  { kind: 'sms', input: '77002', send: '77002', delayMs: 800 },
  { kind: 'sms', input: 'simulate off', send: 'simulate off', delayMs: 400 },
  { kind: 'sms', input: 'STOP', send: 'STOP', delayMs: 250 },
  { kind: 'sms', input: 'START', send: 'START', delayMs: 250 },
  { kind: 'sms', input: 'DELETE', send: 'DELETE', delayMs: 250 },
];

export const FIXTURE_TITLE = 'Blackout Line (DEMO data): ZIP alert, shelter, check-in and simulation';

function normaliseTrace(events: HandsetTraceEvent[], stepIndex: number): HandsetTraceEvent[] {
  const base = (stepIndex + 1) * 1000;
  return events.map((event, k) => {
    const { durationMs: _dropped, ...rest } = event;
    return { ...rest, at: base + k * 20 };
  });
}

/** Runs the script through the real handler and returns the fixture. */
export async function recordBlackoutFixture(): Promise<Fixture> {
  const clock = new TestClock(Date.UTC(2026, 10, 29, 15, 0, 0));
  const handler = createHandler(
    createDeps({}, { store: new MemoryStore(), clock, sms: new RecordingSms() }),
  );

  const configRes = await handler({ method: 'GET', path: '/api/config', query: {}, headers: {}, body: undefined });
  if (configRes.status !== 200) throw new Error('could not read /api/config');
  const limits = (configRes.body as ServerConfig).limits;

  const steps: FixtureStep[] = [];
  for (const [i, s] of SCRIPT.entries()) {
    const res = await handler({
      method: 'POST',
      path: '/api/web/blackout-line',
      query: {},
      headers: {},
      body: {
        from: handsetConfig.fakeFrom,
        text: s.send,
        channel: s.kind === 'ussd' ? 'ussd' : 'web',
        ...(s.kind === 'ussd' ? { sessionId: 'record-1' } : {}),
      },
    });
    if (res.status !== 200) throw new Error(`step ${i} (${s.input}) answered ${res.status}`);
    const body = res.body as {
      messages: { text: string; endSession?: boolean }[];
      trace: HandsetTraceEvent[];
    };
    // The kit allows 10 messages a minute per number. A person does not type faster than that.
    clock.advance(61_000);
    steps.push({
      when: { kind: s.kind, input: s.input },
      delayMs: s.delayMs,
      replies: body.messages.map((m) =>
        m.endSession === undefined ? { text: m.text } : { text: m.text, endSession: m.endSession },
      ),
      trace: normaliseTrace(body.trace, i),
    });
  }

  return {
    version: 1,
    id: 'blackout-line-demo',
    title: FIXTURE_TITLE,
    appId: 'blackout-line',
    limits: JSON.parse(JSON.stringify(limits)) as Fixture['limits'],
    steps,
  };
}

/** The exact text written to the file. */
export function serialiseFixture(fixture: Fixture): string {
  return `${JSON.stringify(fixture, null, 2)}\n`;
}
