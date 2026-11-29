import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROCESSOR_COPY } from '../src/processor.js';
import { hasStopped, isSubscribed } from '../src/subscription.js';
import { makeHarness, PHONE } from './processor-helpers.js';

describe('hasStopped and a durable STOP (K1)', () => {
  it('a number that never wrote and sends STOP is remembered as stopped', async () => {
    const h = makeHarness();
    expect(await hasStopped(h.store, PHONE)).toBe(false);
    const out = await h.processor.process(h.msg('STOP'));
    expect(out.map((m) => m.text)).toEqual([DEFAULT_PROCESSOR_COPY.notSubscribed]);
    expect(await hasStopped(h.store, PHONE)).toBe(true);
    expect(await isSubscribed(h.store, PHONE)).toBe(false);
    const again = await h.processor.process(h.msg('STOP'));
    expect(again.map((m) => m.text)).toEqual([DEFAULT_PROCESSOR_COPY.notSubscribed]);
    expect(await hasStopped(h.store, PHONE)).toBe(true);
  });

  it('later ordinary messages from that number are ignored, and START restores service', async () => {
    const h = makeHarness();
    await h.processor.process(h.msg('STOP'));
    expect(await h.processor.process(h.msg('echo hi'))).toEqual([]);
    await h.processor.process(h.msg('START'));
    expect(await isSubscribed(h.store, PHONE)).toBe(true);
    expect(await hasStopped(h.store, PHONE)).toBe(false);
    expect((await h.processor.process(h.msg('echo hi'))).length).toBeGreaterThan(0);
  });

  it('follows the lifecycle of a number that wrote first: message, STOP, START, DELETE', async () => {
    const h = makeHarness();
    await h.processor.process(h.msg('echo hi'));
    expect(await hasStopped(h.store, PHONE)).toBe(false);
    await h.processor.process(h.msg('STOP'));
    expect(await hasStopped(h.store, PHONE)).toBe(true);
    await h.processor.process(h.msg('START'));
    expect(await hasStopped(h.store, PHONE)).toBe(false);
    await h.processor.process(h.msg('STOP'));
    await h.processor.process(h.msg('DELETE'));
    expect(await hasStopped(h.store, PHONE)).toBe(false);
    expect(await h.store.read(`user:${PHONE}`)).toBeUndefined();
  });

  it('a stop from one number does not affect another', async () => {
    const h = makeHarness();
    await h.processor.process(h.msg('STOP', 'sms', '+2348050000001'));
    expect(await hasStopped(h.store, '+2348050000002')).toBe(false);
  });

  it('rejects with the same error when the store read rejects', async () => {
    const h = makeHarness();
    const boom = new Error('store down');
    vi.spyOn(h.store, 'read').mockRejectedValue(boom);
    await expect(hasStopped(h.store, PHONE)).rejects.toBe(boom);
  });

  it('never writes to the store', async () => {
    const h = makeHarness();
    const write = vi.spyOn(h.store, 'write');
    await hasStopped(h.store, PHONE);
    await h.store.write(`user:${PHONE}`, { subscribed: false });
    write.mockClear();
    await hasStopped(h.store, PHONE);
    expect(write).not.toHaveBeenCalled();
  });
});
