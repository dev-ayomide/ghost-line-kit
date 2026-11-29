// The Simulation marker, added in one place so no tool can forget it. Pure.
import type { ChannelType } from '@ghostline/kit';
import { blackoutConfig } from './app.config.ts';
import type { Messages } from './copy.ts';

/**
 * While Simulation is on, every reply starts with `SIMULATION ONLY.` and ends with
 * `Not real. Send SIMULATE OFF to end.` On USSD the first line is `SIMULATION ONLY`, so the
 * screen stays within 140 characters. The marker comes before the action only in Simulation.
 */
export function withMarker(
  text: string,
  sim: boolean,
  channel: ChannelType,
  copy: Messages = blackoutConfig.copy,
): string {
  if (!sim) return text;
  if (channel === 'ussd') return `${copy.simUssd}\n${text}`;
  return `${copy.simPrefix} ${text} ${copy.simSuffix}`;
}

/** How many characters `withMarker` adds, so budgets can be reduced before a summary is built. */
export function markerReserve(sim: boolean, channel: ChannelType, copy: Messages = blackoutConfig.copy): number {
  if (!sim) return 0;
  if (channel === 'ussd') return copy.simUssd.length + 1;
  return copy.simPrefix.length + copy.simSuffix.length + 2;
}
