// Starts the real Node listener on an ephemeral port and posts what Africa's Talking posts.
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MemoryStore, TestClock } from '@ghostline/kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHandler } from '../server/handler.ts';
import { createNodeListener } from '../server/node-listener.ts';
import { createDeps } from '../server/wire.ts';
import { ENV, SECRET, fakeFetch, ussdForm } from './support/hooks-env.ts';

const f = fakeFetch();
const server = createServer(
  createNodeListener(createHandler(createDeps({ ...ENV }, { store: new MemoryStore(), clock: new TestClock(1), fetch: f.fetch }))),
);
let base = '';
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const post = (path: string, body: string, type = 'application/x-www-form-urlencoded') =>
  fetchReal(`${base}${path}`, { method: 'POST', headers: { 'content-type': type }, body });
// The no-network setup replaces the global fetch, so talk to the local server with node:http.
function fetchReal(url: string, init: { method: string; headers: Record<string, string>; body: string }) {
  return new Promise<{ status: number; type: string; text: string }>((resolve, reject) => {
    const req = request(url, { method: init.method, headers: init.headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, type: String(res.headers['content-type']), text }));
    });
    req.on('error', reject);
    req.end(init.body);
  });
}

describe('Node listener with a real form post', () => {
  it('USSD: plain text CON body, not JSON-quoted', async () => {
    const res = await post(`/hook/ussd/oja-ghost?secret=${SECRET}`, ussdForm('+2348012345678', ''));
    expect(res.status).toBe(200);
    expect(res.type).toContain('text/plain');
    expect(res.text).toMatch(/^(CON|END) \S/);
    expect(res.text.startsWith('"')).toBe(false);
  });
  it('USSD: wrong secret gives 401 JSON', async () => {
    const res = await post('/hook/ussd/oja-ghost?secret=nope', ussdForm('+2348012345678', ''));
    expect(res.status).toBe(401);
    expect(res.type).toContain('application/json');
  });
  it('SMS: form post gives 200 with an empty body and one sandbox call', async () => {
    const before = f.calls.length;
    const body = new URLSearchParams({ from: '+2348012345678', to: '1', text: 'HELP', id: 'm1' }).toString();
    const res = await post(`/hook/sms/oja-ghost?secret=${SECRET}`, body);
    expect(res.status).toBe(200);
    expect(res.text).toBe('');
    expect(f.calls.length).toBeGreaterThan(before);
  });
});
