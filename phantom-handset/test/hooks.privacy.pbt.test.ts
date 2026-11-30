import fc from 'fast-check';
import { ProductionLogger } from '@ghostline/kit';
import { describe, expect, it } from 'vitest';
import { SECRET, smsForm, stubSetup, ussdForm } from './support/hooks-env.ts';

const phone = fc.stringMatching(/^\+234[0-9]{10}$/);
const word = fc.stringMatching(/^[a-z]{8,20}$/);

describe('hook logs (P5)', () => {
  it('never hold the secret, the message text or the unmasked number', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('sms' as const, 'ussd' as const), phone, word, word, fc.boolean(), async (kind, from, text, wrong, good) => {
        fc.pre(wrong !== SECRET);
        const lines: string[] = [];
        const sink = (l: string) => lines.push(l);
        const s = stubSetup({
          logger: new ProductionLogger({ info: sink, error: sink }),
          respond: (i) => [{ to: i.from, text: `echo ${i.text}` }],
        });
        const body = kind === 'sms' ? smsForm(from, text) : ussdForm(from, text);
        await s.post(kind, body, { secret: good ? SECRET : wrong });
        const all = lines.join('\n');
        expect(all).not.toContain(SECRET);
        expect(all).not.toContain(wrong);
        expect(all).not.toContain(text);
        expect(all).not.toContain(from);
        expect(all).not.toContain(from.slice(1));
      }),
    );
  });
  it('logs a rejected secret as HOOK_REJECTED, and a good request with an id and lengths only', async () => {
    const lines: string[] = [];
    const sink = (l: string) => lines.push(l);
    const s = stubSetup({ logger: new ProductionLogger({ info: sink, error: sink }), respond: (i) => [{ to: i.from, text: 'ok' }] });
    await s.post('sms', smsForm('+2348012345678', 'hello'), { secret: 'nope' });
    await s.post('sms', smsForm('+2348012345678', 'hello'), { secret: SECRET });
    expect(lines[0]).toContain('HOOK_REJECTED');
    const inbound = JSON.parse(lines[1] ?? '{}');
    expect(inbound).toMatchObject({ event: 'HOOK_SMS_INBOUND', messageLength: 5, phone: '+234******5678' });
  });
});
