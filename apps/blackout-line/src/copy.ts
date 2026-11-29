// Message templates: the type and the fill helper. The templates themselves live in app.config.ts.

/**
 * Every template. One flat interface, so a key missing from the config is a type error.
 * Templates use {slot} placeholders. English only (Requirement 10.12).
 */
export interface Messages {
  /** Added in front of the first reply to a new Person (SMS and web). */
  firstUse: string;
  menuSms: string;
  unrecognized: string;
  errorReply: string;
  askZip: string;
  alertsNone: string;
  alertsUnknownZip: string;
  alertsUnavailable: string;
  alertsAge: string;
  /** The line that says how many alerts are not shown. */
  alertsMore: string;
  alertsNoMore: string;
  /** USSD only: tells the Person where the full text is. */
  ussdHint: string;
  shelterGo: string;
  shelterNone: string;
  helpDanger: string;
  /** SMS to a family member. */
  checkInOk: string;
  checkInHelp: string;
  invitation: string;
  // Simulation
  simPrefix: string;
  simSuffix: string;
  simUssd: string;
  simOn: string;
  simOff: string;
  simNoFamily: string;
}

const SLOT = /\{([A-Za-z0-9]+)\}/g;

/** Fills {slots}. A slot with no value is a programming error and throws. */
export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(SLOT, (_m, slot: string) => {
    const v = Object.hasOwn(values, slot) ? values[slot] : undefined;
    if (v === undefined) throw new Error(`Missing copy slot: ${slot}`);
    return String(v);
  });
}

/** Names of the {slots} in a template, in order of first appearance. */
export function slotsOf(template: string): string[] {
  const out: string[] = [];
  for (const m of template.matchAll(SLOT)) {
    const s = m[1];
    if (s !== undefined && !out.includes(s)) out.push(s);
  }
  return out;
}
