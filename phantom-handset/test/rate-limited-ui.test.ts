import { describe, expect, it } from 'vitest';
import type { SendRequest, SendResponse } from '../shared/api';
import { handsetConfig } from '../src/config/handset-config';
import { parseSendResponse } from '../src/transport/guards';
import { executePlan } from '../src/state/useHandset';
import { rateLimitedMessage } from '../src/state/rateLimit';
import type { HandsetAction } from '../src/state/reducer';

const request: SendRequest = { appId: 'oja-ghost', from: '+2340000001234', text: 'HELP' };

async function run(response: SendResponse, windowMs: number | undefined, kind: 'sms' | 'ussd' = 'sms') {
  const actions: HandsetAction[] = [];
  await executePlan(
    { kind, request },
    {
      transport: { send: async () => response },
      dispatch: (a) => void actions.push(a),
      now: () => 1,
      rateLimitWindowMs: () => windowMs,
    },
  );
  return actions;
}

describe('rateLimited in the guard', () => {
  it('accepts true and absent, rejects other types', () => {
    expect(parseSendResponse({ messages: [], trace: [], rateLimited: true })?.rateLimited).toBe(true);
    expect(parseSendResponse({ messages: [], trace: [] })?.rateLimited).toBeUndefined();
    expect(parseSendResponse({ messages: [], trace: [], rateLimited: 'yes' })).toBeUndefined();
  });
});

describe('rateLimitedMessage', () => {
  it('takes the seconds from the server window, not from the browser', () => {
    expect(rateLimitedMessage(handsetConfig.copy.errors, 60_000)).toBe(
      'Too many messages. Wait 60 seconds and try again.',
    );
    expect(rateLimitedMessage(handsetConfig.copy.errors, 15_500)).toContain('16 seconds');
  });
  it('has a line without a number when the window is unknown', () => {
    expect(rateLimitedMessage(handsetConfig.copy.errors, undefined)).toBe(
      handsetConfig.copy.errors.rateLimitedUnknown,
    );
  });
});

describe('executePlan with a rate-limited reply', () => {
  it('shows the line as a notice (sms) with the seconds from the config', async () => {
    const actions = await run({ messages: [], trace: [], rateLimited: true }, 30_000);
    expect(actions.map((a) => a.type)).toEqual(['sms/sent', 'sms/error']);
    expect(actions[1]).toMatchObject({ message: 'Too many messages. Wait 30 seconds and try again.' });
  });
  it('does the same for ussd', async () => {
    const actions = await run({ messages: [], trace: [], rateLimited: true }, 60_000, 'ussd');
    expect(actions.map((a) => a.type)).toEqual(['ussd/sent', 'ussd/error']);
  });
  it('treats an empty reply without the flag as before', async () => {
    const actions = await run({ messages: [], trace: [] }, 60_000);
    expect(actions.map((a) => a.type)).toEqual(['sms/sent', 'sms/reply']);
  });
});
