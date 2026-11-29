import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ToolRegistry } from '../src/agent/tool-registry.js';
import { KitError, toUserMessage } from '../src/errors.js';
import { LIMITS } from '../src/limits.js';
import { StoreError } from '../src/store/store.js';
import { makeHarness } from './processor-helpers.js';

// The kit's current texts, pinned so a change to a default is caught here.
const DEFAULTS = {
  generic: 'Something went wrong. Try again. Send HELP for options.',
  invalidInput: 'That did not work. Send HELP for options.',
  unavailable: 'Service briefly unavailable. Try again in a moment.',
  rateLimited: 'Too many messages. Wait 1 min and try again.',
  unknownTool: 'That is not available. Try again or send HELP for options.',
  invalidToolInput: 'That did not work. Check your message and try again. Send HELP for options.',
  toolFailed: 'Something went wrong. Try again in a moment. Send HELP for options.',
};

const COPY = {
  generic: 'Something went wrong. Try again. Send MENU for options.',
  invalidInput: 'That did not work. Send MENU for options.',
  unavailable: 'Service is down. Try again in a moment. Call 911 in an emergency.',
  rateLimited: 'Too many messages. Wait 1 min, then try again.',
  unknownTool: 'That is not available. Try again or send MENU for options.',
  toolFailed: 'Something went wrong. Try again in a moment. Send MENU for options.',
};

async function registryWith(opts?: ConstructorParameters<typeof ToolRegistry>[0]) {
  const r = new ToolRegistry(opts);
  r.register({
    name: 'boom',
    description: 'throws',
    inputSchema: z.object({ n: z.number() }),
    execute: async () => {
      throw new Error('secret detail');
    },
  });
  return r;
}

describe('errorCopy (K2): defaults are unchanged', () => {
  it('ToolRegistry without options returns today\'s texts', async () => {
    const r = await registryWith();
    expect(await r.invoke('nope', {})).toEqual({ ok: false, userMessage: DEFAULTS.unknownTool });
    expect(await r.invoke('boom', { n: 'x' })).toEqual({ ok: false, userMessage: DEFAULTS.invalidToolInput });
    expect(await r.invoke('boom', { n: 1 })).toEqual({ ok: false, userMessage: DEFAULTS.toolFailed });
  });

  it('toUserMessage without errorCopy returns today\'s texts', () => {
    expect(toUserMessage(new Error('x'))).toBe(DEFAULTS.generic);
    expect(toUserMessage(KitError.generic('x'))).toBe(DEFAULTS.generic);
    expect(toUserMessage(KitError.invalidInput())).toBe(DEFAULTS.invalidInput);
    expect(toUserMessage(KitError.rateLimited())).toBe(DEFAULTS.rateLimited);
    expect(toUserMessage(new StoreError('read', 'k'))).toBe(DEFAULTS.unavailable);
  });

  it('MessageProcessor without errorCopy replies with today\'s texts', async () => {
    const h = makeHarness();
    vi.spyOn(h.store, 'read').mockRejectedValue(new Error('db'));
    const out = await h.processor.process(h.msg('echo hi'));
    expect(out.map((m) => m.text)).toEqual([DEFAULTS.generic]);
  });
});

describe('errorCopy (K2): supplied texts are used', () => {
  it('ToolRegistry uses unknownTool, invalidInput and toolFailed', async () => {
    const r = await registryWith({ errorCopy: COPY });
    expect(await r.invoke('nope', {})).toEqual({ ok: false, userMessage: COPY.unknownTool });
    expect(await r.invoke('boom', { n: 'x' })).toEqual({ ok: false, userMessage: COPY.invalidInput });
    expect(await r.invoke('boom', { n: 1 })).toEqual({ ok: false, userMessage: COPY.toolFailed });
  });

  it('MessageProcessor uses generic for a plain error and unavailable for a store error', async () => {
    const plain = makeHarness({ errorCopy: COPY });
    vi.spyOn(plain.store, 'read').mockRejectedValue(new Error('db'));
    expect((await plain.processor.process(plain.msg('echo hi'))).map((m) => m.text)).toEqual([COPY.generic]);

    const store = makeHarness({ errorCopy: COPY });
    vi.spyOn(store.store, 'read').mockRejectedValue(new StoreError('read', 'k'));
    expect((await store.processor.process(store.msg('echo hi'))).map((m) => m.text)).toEqual([COPY.unavailable]);
  });

  it('MessageProcessor uses rateLimited for a number over the inbound limit', async () => {
    const h = makeHarness({ errorCopy: COPY });
    for (let i = 0; i < LIMITS.rateLimit.maxInbound; i += 1) {
      await h.rateLimiter.check('+2348051234567', 'inbound');
    }
    const out = await h.processor.process(h.msg('echo hi'));
    expect(out.map((m) => m.text)).toEqual([COPY.rateLimited]);
  });

  it('a partial errorCopy replaces only the supplied fields', () => {
    const h = makeHarness({ errorCopy: { generic: COPY.generic } });
    expect(h).toBeDefined();
    expect(toUserMessage(KitError.invalidInput(), { generic: COPY.generic })).toBe(DEFAULTS.invalidInput);
    expect(toUserMessage(new Error('x'), { generic: COPY.generic })).toBe(COPY.generic);
  });
});

describe('errorCopy (K2): bad texts throw at construction', () => {
  const bad: [string, string][] = [
    ['not GSM-7', 'Something broke \u20A6. Try again.'],
    ['too long', `Try again. ${'a'.repeat(LIMITS.reply.errorMaxLength)}`],
    ['no recovery word', 'Something broke.'],
    ['stack trace', 'Error: boom\n    at run (x.js:1:1) Try again.'],
    ['empty', ''],
  ];
  it.each(bad)('MessageProcessor rejects a text that is %s', (_label, text) => {
    expect(() => makeHarness({ errorCopy: { generic: text } })).toThrow(/^Invalid errorCopy/);
  });
  it.each(bad)('ToolRegistry rejects a text that is %s', (_label, text) => {
    expect(() => new ToolRegistry({ errorCopy: { toolFailed: text } })).toThrow(/^Invalid errorCopy/);
  });
});
