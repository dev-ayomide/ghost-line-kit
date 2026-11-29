// Startup check of the config. Throws one Error listing every problem (Requirement 2.3 of tasks).
// Catches mistakes before a person sees them: a non-GSM-7 character, a text that is too long,
// a text that tells people to send HELP for options, a budget too small to keep action and source,
// and a User-Agent that could identify a person.
import { detectEncoding, LIMITS } from '@ghostline/kit';
import { blackoutConfig, summaryCtx, type BlackoutConfig, type SourceKind } from './app.config.ts';
import { slotsOf, fill } from './copy.ts';
import { minBudget } from './summary.ts';

/** Largest text for one SMS reply: three segments, less one line break and the next step. */
const SMS_REPLY_MAX = LIMITS.reply.maxPreferredSegments * LIMITS.sms.gsm7.concatSegment - 1 - LIMITS.reply.nextStepMaxLength;
/** Texts sent to a family member: at most two segments. */
const FAMILY_TEXT_MAX = 2 * LIMITS.sms.gsm7.concatSegment;
const FAMILY_KEYS = new Set(['checkInOk', 'checkInHelp', 'invitation']);

const USER_AGENT_RE = /^[A-Za-z]+\/\d+(\.\d+)* \([A-Za-z ]+\)$/;
/** "HELP for options" would send a confused person to a family alarm. */
const HELP_OPTIONS_RE = /\bHELP\s+for\s+options\b/i;

export function checkConfig(config: BlackoutConfig = blackoutConfig): void {
  const problems: string[] = [];
  const gsm7 = (label: string, text: string): void => {
    if (typeof text !== 'string' || text === '') problems.push(`${label} is empty`);
    else if (detectEncoding(text) !== 'GSM-7') problems.push(`${label} is not GSM-7`);
    else if (HELP_OPTIONS_RE.test(text)) problems.push(`${label} names HELP as a way to get options`);
  };

  // Templates: fill every slot with a realistic value, then check the result.
  const sample: Record<string, string> = {
    zip: '77002',
    time: '14:05 UTC',
    source: config.sources.live.line,
    official: config.officialLine,
    emergency: config.emergencyNumber,
    info: config.infoNumber,
    label: config.shelterLabel,
    name: 'Demo Shelter HOU-1',
    address: '300 Placeholder Rd',
    distance: '12.3',
    n: '10',
    code: config.shortCode,
    minutes: String(Math.round(config.limits.simulationMs / 60_000)),
  };
  for (const [key, template] of Object.entries(config.copy)) {
    const values = Object.fromEntries(slotsOf(template).map((s) => [s, sample[s] ?? 'X'.repeat(config.limits.labelMax)]));
    const text = fill(template, values);
    gsm7(`copy.${key}`, text);
    const max = FAMILY_KEYS.has(key) ? FAMILY_TEXT_MAX : SMS_REPLY_MAX;
    if (text.length > max) problems.push(`copy.${key} is ${text.length} characters, the limit is ${max}`);
  }
  if (config.copy.ussdHint.length > LIMITS.reply.nextStepMaxLength) problems.push('copy.ussdHint is too long');

  // Fixed texts.
  for (const [key, text] of Object.entries(config.processorCopy)) {
    gsm7(`processorCopy.${key}`, text);
    if (text.length > LIMITS.reply.errorMaxLength) problems.push(`processorCopy.${key} is too long`);
  }
  for (const [key, text] of Object.entries(config.errorCopy)) {
    gsm7(`errorCopy.${key}`, text);
    if (text.length > LIMITS.reply.errorMaxLength) problems.push(`errorCopy.${key} is too long`);
  }
  gsm7('nextStep', config.nextStep);
  if (config.nextStep.length > LIMITS.reply.nextStepMaxLength) problems.push('nextStep is too long');
  gsm7('officialLine', config.officialLine);
  gsm7('shelterLabel', config.shelterLabel);
  for (const [kind, s] of Object.entries(config.sources)) {
    gsm7(`sources.${kind}.line`, s.line);
    gsm7(`sources.${kind}.noInstruction`, s.noInstruction);
  }
  for (const [sev, text] of Object.entries(config.generic)) gsm7(`generic.${sev}`, text);

  // Budgets: every kind of data must keep at least the first actionChars of action, the source
  // line and the official line, on SMS and on a USSD screen (with the Simulation marker).
  for (const kind of Object.keys(config.sources) as SourceKind[]) {
    const min = minBudget(summaryCtx(config, kind));
    const simulating = kind === 'simulation';
    const ussd = LIMITS.ussd.screenSoftTarget - (simulating ? config.copy.simUssd.length + 1 : 0);
    const sms = SMS_REPLY_MAX - (simulating ? config.copy.simPrefix.length + config.copy.simSuffix.length + 2 : 0);
    const perAlert = config.limits.perAlertSegments * LIMITS.sms.gsm7.concatSegment;
    if (min > ussd) problems.push(`budget for ${kind} on USSD is ${ussd}, below the minimum ${min}`);
    if (min > sms) problems.push(`budget for ${kind} on SMS is ${sms}, below the minimum ${min}`);
    if (min > perAlert) problems.push(`one ${kind} summary may use ${perAlert}, below the minimum ${min}`);
  }

  // User-Agent: a generic app name and version only.
  const ua = config.userAgent;
  if (!USER_AGENT_RE.test(ua) || ua.includes('@') || /\d{7,}/.test(ua) || /http/i.test(ua)) {
    problems.push('userAgent must be a generic app name and version, with no email, number or link');
  }

  if (problems.length > 0) throw new Error(`Invalid Blackout Line config: ${problems.join('; ')}`);
}
