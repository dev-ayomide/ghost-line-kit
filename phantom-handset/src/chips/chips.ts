/**
 * Quick_Start_Chips: pure helpers. The chips are written in Handset_Config. Nothing here touches
 * React, the DOM or the network, so tests can cover every chip of every app.
 */
import type { Limits } from '../../shared/api';
import type { AppProfile, HandsetConfig } from '../config/handset-config';
import { parseUssd } from '../keypad/compose';
import { acceptedInputs, matchStep, type Fixture } from '../fixtures/schema';
import { isComposable, smsCount } from '../sms/counter';

export interface Chip {
  id: string;
  kind: 'text' | 'dial';
  /** The visible button text. */
  label: string;
  /** The message to send, or the USSD code to dial. */
  value: string;
}

/** The chips of one app. A dial chip's value is the app's own USSD code, so it cannot drift. */
export function chipsFor(profile: AppProfile, copy: Pick<HandsetConfig['copy']['chips'], 'dialLabel'>): readonly Chip[] {
  return profile.chips.map((c) =>
    c.kind === 'dial'
      ? { id: c.id, kind: 'dial', label: copy.dialLabel.replace('{code}', profile.ussdCode), value: profile.ussdCode }
      : { id: c.id, kind: 'text', label: c.text, value: c.text },
  );
}

/** Problems with a chip. An empty list means it is valid. Limits come from the server config. */
export function validateChip(chip: Chip, limits: Pick<Limits, 'sms'>): string[] {
  const problems: string[] = [];
  if (chip.value.trim() === '') problems.push('empty');
  if (chip.kind === 'dial') {
    if (parseUssd(chip.value) === undefined) problems.push('not a USSD code');
    return problems;
  }
  for (const c of chip.value) {
    if (!isComposable(c)) {
      problems.push(`character not allowed: ${c}`);
      break;
    }
  }
  if (smsCount(chip.value, limits.sms).segments > 1) problems.push('longer than one SMS segment');
  return problems;
}

/** In scripted mode a chip works only when the loaded replay has a step for it. */
export function chipHasScriptedReply(chip: Chip, fixture: Fixture | undefined): boolean {
  if (!fixture) return false;
  if (chip.kind === 'dial') {
    return acceptedInputs(fixture).some((i) => i.trim() === chip.value) || matchStep(fixture, 'ussd', chip.value) !== undefined;
  }
  return matchStep(fixture, 'sms', chip.value) !== undefined;
}
