import { MemoryStore } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { createHandler } from '../server/handler.ts';
import { createDeps } from '../server/wire.ts';

const FROM = '+2340000001234';
const OTHER = '+2340000004321';

function setup(env: Record<string, string> = {}) {
  const handler = createHandler(createDeps(env, { store: new MemoryStore() }));
  const send = async (from: string, text: string) => {
    const res = await handler({
      method: 'POST',
      path: '/api/web/oja-ghost',
      query: {},
      headers: {},
      body: { from, text },
    });
    expect(res.status).toBe(200);
    return res.body as { messages: { text: string }[]; rateLimited?: true };
  };
  return { send };
}

describe.each([{ HANDSET_TRACE: 'on' }, { HANDSET_TRACE: 'off' }])('rate-limited reply, %o', (env) => {
  it('flags the over-limit message, and only that one', async () => {
    const { send } = setup(env);
    const bodies = [];
    for (let i = 0; i < 12; i++) bodies.push(await send(FROM, 'HELP'));
    const firstLimited = bodies.findIndex((b) => b.rateLimited === true);
    expect(firstLimited).toBeGreaterThan(0);
    for (let i = 0; i < firstLimited; i++) {
      expect(bodies[i]?.rateLimited).toBeUndefined();
      expect(bodies[i]?.messages.length).toBeGreaterThan(0);
    }
    const limited = bodies[firstLimited];
    expect(limited?.messages).toEqual([]);
    expect(Object.keys(limited ?? {}).sort()).toEqual(['messages', 'rateLimited', 'trace']);
    expect(JSON.stringify(limited)).not.toContain(FROM);
  });

  it('does not affect a different number', async () => {
    const { send } = setup(env);
    for (let i = 0; i < 12; i++) await send(FROM, 'HELP');
    const other = await send(OTHER, 'HELP');
    expect(other.rateLimited).toBeUndefined();
    expect(other.messages.length).toBeGreaterThan(0);
  });
});
