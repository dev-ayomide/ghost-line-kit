import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chipsFor, chipHasScriptedReply } from '../src/chips/chips';
import { handsetConfig } from '../src/config/handset-config';
import { loadFixtures } from '../src/fixtures/loader';
import { planFor } from '../src/state/plan-action';
import { initialState, reduce, type HandsetAction, type HandsetState, type Screen } from '../src/state/reducer';
import { isComposable } from '../src/sms/counter';

const NUM_RUNS = Number(process.env.FC_NUM_RUNS ?? 100);
const config = handsetConfig;

const apply = (s: HandsetState, ...actions: HandsetAction[]): HandsetState =>
  actions.reduce((acc, a) => reduce(acc, a, config), s);

/** Screens that can be opened without a USSD session or an open message. */
const SCREENS: Screen[] = ['home', 'apps', 'dial', 'messages', 'inbox', 'sent', 'compose', 'settings'];
const genScreen = fc.constantFrom(...SCREENS);
const genText = fc
  .array(fc.integer({ min: 0x20, max: 0x7e }).map((c) => String.fromCharCode(c)).filter(isComposable), { minLength: 1, maxLength: 60 })
  .map((cs) => cs.join(''))
  .filter((t) => t.trim() !== '');
const genApp = fc.constantFrom(...config.apps.map((a) => a.id));

describe('quickSend (property)', () => {
  it('plans the same send as typing the text on Write and pressing Call, from any screen', () => {
    fc.assert(
      fc.property(genScreen, genApp, genText, (screen, appId, text) => {
        const start = apply(initialState(config, { activeApp: appId }), { type: 'openScreen', screen });
        // Typed: open Write, type each character, press Call.
        const typed = apply(
          start,
          { type: 'openScreen', screen: 'compose' },
          ...[...text].map((char): HandsetAction => ({ type: 'type', char, at: 1 })),
        );
        const typedPlan = planFor(typed, { type: 'call', at: 2 }, config);
        // Chip: one action.
        const quick: HandsetAction = { type: 'quickSend', text };
        const quickPlan = planFor(start, quick, config);
        const quickState = reduce(start, quick, config);
        expect(quickPlan).toEqual(typedPlan);
        expect(quickState.screen).toBe('compose');
        expect(quickState.compose.text).toBe(typed.compose.text);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('quick-start chips (state)', () => {
  const oja = config.apps[0]!;

  it('a second activation while the first is in flight sends nothing and changes nothing', () => {
    const s0 = initialState(config, { activeApp: oja.id });
    const action: HandsetAction = { type: 'quickSend', text: 'price rice mile12' };
    const plan = planFor(s0, action, config);
    expect(plan.kind).toBe('sms');
    if (plan.kind !== 'sms') return;
    const busy = apply(s0, action, { type: 'sms/sent', appId: oja.id, request: plan.request, at: 3 });
    expect(busy.busy).toBe(true);
    expect(planFor(busy, action, config)).toEqual({ kind: 'none' });
    expect(reduce(busy, action, config)).toBe(busy);
  });

  it('a dial chip plans the same dial as the keypad and the Call key', () => {
    const s0 = initialState(config, { activeApp: oja.id });
    const keys = [...oja.ussdCode].map((c): HandsetAction => ({ type: 'key', key: c as '*' | '#' | '0', at: 1 }));
    const keyed = apply(s0, ...keys);
    const keyedPlan = planFor(keyed, { type: 'call', at: 2 }, config);
    const chipPlan = planFor(s0, { type: 'quickDial', code: oja.ussdCode }, config);
    expect(chipPlan.kind).toBe('ussd');
    expect(chipPlan).toEqual(keyedPlan);
  });

  it('a chip on the USSD screen ends that session first, as End does', () => {
    const s0 = initialState(config, { activeApp: oja.id });
    const dial = planFor(s0, { type: 'quickDial', code: oja.ussdCode }, config);
    if (dial.kind !== 'ussd') throw new Error('expected a ussd plan');
    const inSession = apply(
      s0,
      { type: 'quickDial', code: oja.ussdCode },
      { type: 'ussd/sent', appId: oja.id, request: dial.request, at: 1 },
      { type: 'ussd/reply', appId: oja.id, response: { messages: [{ text: 'Menu' }], trace: [] }, at: 2 },
    );
    expect(inSession.screen).toBe('ussd');
    const after = reduce(inSession, { type: 'quickSend', text: 'HELP' }, config);
    expect(after.screen).toBe('compose');
    expect(after.apps[oja.id]?.ussd).toBeUndefined();
  });

  it('dismisses a notice and still sends', () => {
    const s0 = apply(initialState(config, { activeApp: oja.id }), { type: 'sms/error', appId: oja.id, message: 'Try again.' });
    expect(s0.notice).toBeDefined();
    expect(planFor(s0, { type: 'quickSend', text: 'HELP' }, config).kind).toBe('sms');
  });

  it('in scripted mode a chip is usable only when the loaded replay has a step for it', () => {
    const { fixtures } = loadFixtures();
    expect(fixtures.length).toBeGreaterThan(0);
    for (const fixture of fixtures) {
      const profile = config.apps.find((a) => a.id === fixture.appId)!;
      const chips = chipsFor(profile, config.copy.chips);
      for (const input of fixture.steps.filter((st) => st.when.kind === 'sms').map((st) => st.when.input)) {
        expect(chipHasScriptedReply({ id: 'x', kind: 'text', label: input, value: input }, fixture)).toBe(true);
      }
      const nowhere = { id: 'x', kind: 'text' as const, label: 'zzz no such step', value: 'zzz no such step' };
      expect(chipHasScriptedReply(nowhere, fixture)).toBe(false);
      expect(chipHasScriptedReply(chips[0]!, undefined)).toBe(false);
    }
  });
});
