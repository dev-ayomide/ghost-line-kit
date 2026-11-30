// Curl-style tests: each case is one HTTP request against the real handler wiring and the real apps.
import { describe, expect, it } from 'vitest';
import { SANDBOX_URL, SECRET, realSetup, smsForm, ussdForm } from './support/hooks-env.ts';

const FROM = '+2348012345678';
const APPS = ['oja-ghost', 'blackout-line'] as const;

describe.each(APPS)('SMS route for %s', (app) => {
  const path = `/hook/sms/${app}`;
  it('good secret: 200, empty body, one reply sent through the AT sandbox', async () => {
    const t = realSetup();
    const res = await t.post(path, smsForm(FROM, 'HELP'));
    expect(res.status).toBe(200);
    expect(res.body).toBe('');
    expect(t.calls.length).toBeGreaterThan(0);
    for (const c of t.calls) {
      expect(c.url).toBe(SANDBOX_URL);
      expect(c.body.get('to')).toBe(FROM);
    }
  });
  it('accepts a JSON body too', async () => {
    const t = realSetup();
    const res = await t.post(path, { from: FROM, to: '1', text: 'HELP' });
    expect(res.status).toBe(200);
  });
  it('bad and missing secret: 401, nothing sent', async () => {
    const t = realSetup();
    expect((await t.post(path, smsForm(FROM, 'HELP'), 'wrong')).status).toBe(401);
    expect((await t.post(path, smsForm(FROM, 'HELP'), undefined)).status).toBe(401);
    expect(t.calls).toHaveLength(0);
  });
  it('bad payload: 400', async () => {
    const t = realSetup();
    expect((await t.post(path, 'nonsense=1')).status).toBe(400);
    expect((await t.post(path, undefined)).status).toBe(400);
    expect(t.calls).toHaveLength(0);
  });
  it('GET: 405', async () => {
    expect((await realSetup().call('GET', path, { secret: SECRET }, undefined)).status).toBe(405);
  });
});

describe.each(APPS)('USSD route for %s', (app) => {
  const path = `/hook/ussd/${app}`;
  it('good secret: 200 plain text starting CON or END', async () => {
    const t = realSetup();
    const res = await t.post(path, ussdForm(FROM, ''));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.body).toMatch(/^(CON|END) \S/);
    expect(t.calls).toHaveLength(0);
  });
  it('bad and missing secret: 401', async () => {
    const t = realSetup();
    expect((await t.post(path, ussdForm(FROM, ''), 'wrong')).status).toBe(401);
    expect((await t.post(path, ussdForm(FROM, ''), undefined)).status).toBe(401);
  });
  it('bad payload: 400', async () => {
    expect((await realSetup().post(path, 'text=1')).status).toBe(400);
  });
  it('GET: 405', async () => {
    expect((await realSetup().call('GET', path, { secret: SECRET }, undefined)).status).toBe(405);
  });
});

describe('unknown app and shape of errors', () => {
  it('wrong app: 404 with a short error, for both routes', async () => {
    const t = realSetup();
    for (const kind of ['sms', 'ussd'] as const) {
      const res = await t.post(`/hook/${kind}/nope`, kind === 'sms' ? smsForm(FROM, 'x') : ussdForm(FROM, ''));
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: { code: 'UNKNOWN_APP', message: 'That app is not available.' } });
    }
    expect(t.calls).toHaveLength(0);
  });
  it('a bad secret on an unknown app is 401, so app ids cannot be probed', async () => {
    expect((await realSetup().post('/hook/sms/nope', smsForm(FROM, 'x'), 'wrong')).status).toBe(401);
  });
  it('error bodies never hold the secret or the payload', async () => {
    const t = realSetup();
    const bodies = [
      await t.post('/hook/sms/oja-ghost', 'junk=secretish', SECRET),
      await t.post('/hook/sms/oja-ghost', smsForm(FROM, 'x'), 'guess-123'),
      await t.post('/hook/sms/nope', smsForm(FROM, 'x')),
    ].map((r) => JSON.stringify(r.body));
    for (const b of bodies) {
      expect(b).not.toContain(SECRET);
      expect(b).not.toContain('guess-123');
      expect(b).not.toContain('secretish');
    }
  });
  it('existing routes still work', async () => {
    const t = realSetup();
    expect((await t.call('GET', '/api/health', {}, undefined)).status).toBe(200);
    const res = await t.call('POST', '/api/web/oja-ghost', {}, { from: '+2340000001234', text: 'HELP' });
    expect(res.status).toBe(200);
  });
});
