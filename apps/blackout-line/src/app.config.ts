// Everything the app says, counts or lists lives here (Requirement 1.6): codes, the User-Agent,
// limits, words, copy, the demo ZIP table and the demo shelter list. Pure data, no I/O.
// Every reply is GSM-7, English only, with no emoji, no jokes and no Halloween wording.
import type { ErrorCopy, ProcessorCopy } from '@ghostline/kit';
import type { Messages } from './copy.ts';
import type { Shelter } from './geo.ts';
import type { Severity } from './nws.ts';
import type { SummaryCtx } from './summary.ts';

export type SourceKind = 'live' | 'demo' | 'simulation';

export interface DemoZip {
  lat: number;
  lon: number;
  /** A label only. See the note on `ZIP_ROWS`. */
  state: string;
  source: string;
}

// ---------------------------------------------------------------------------------------------
// Demo ZIP table. DEMO COVERAGE ONLY: 33 ZIPs, not the whole of the US. A ZIP outside it gets the
// "not covered" reply, never "no alerts". Inject another `locateZip` for full coverage.
//
// Provenance (taken from apps/blackout-line/data/demo-zips.csv, prepared by Claude Code):
//  - `lat` and `lon` come from the US Census 2024 Gazetteer ZCTA file (INTPTLAT, INTPTLONG),
//    rounded to 2 decimals. These are the internal points of each ZIP Code Tabulation Area.
//  - The `state` column is NOT from the Census file (the ZCTA gazetteer has no state column). It was
//    added separately and has not been verified against the Census file. The app uses it as a label
//    only, never to choose alerts.
// The app never reads the CSV at runtime. The rows are embedded here.
// ---------------------------------------------------------------------------------------------
const CENSUS_SOURCE = 'US Census 2024 Gazetteer ZCTA (INTPTLAT/INTPTLONG)';

const ZIP_ROWS: readonly (readonly [zip: string, lat: number, lon: number, state: string])[] = [
  ['02108', 42.36, -71.07, 'MA'],
  ['10001', 40.75, -74.0, 'NY'],
  ['27601', 35.77, -78.63, 'NC'],
  ['28202', 35.23, -80.84, 'NC'],
  ['28401', 34.29, -77.97, 'NC'],
  ['30303', 33.75, -84.39, 'GA'],
  ['32202', 30.32, -81.65, 'FL'],
  ['32801', 28.54, -81.37, 'FL'],
  ['33040', 24.54, -81.92, 'FL'],
  ['33130', 25.77, -80.2, 'FL'],
  ['33602', 27.95, -82.46, 'FL'],
  ['36602', 30.7, -88.04, 'AL'],
  ['37203', 36.15, -86.79, 'TN'],
  ['55401', 44.99, -93.27, 'MN'],
  ['60601', 41.89, -87.62, 'IL'],
  ['63101', 38.63, -90.19, 'MO'],
  ['64106', 39.11, -94.57, 'MO'],
  ['68102', 41.26, -95.93, 'NE'],
  ['70112', 29.96, -90.08, 'LA'],
  ['70601', 30.23, -93.22, 'LA'],
  ['70801', 30.45, -91.19, 'LA'],
  ['73102', 35.47, -97.52, 'OK'],
  ['74103', 36.16, -96.0, 'OK'],
  ['75201', 32.79, -96.8, 'TX'],
  ['77002', 29.76, -95.37, 'TX'],
  ['77550', 29.31, -94.77, 'TX'],
  ['78205', 29.42, -98.49, 'TX'],
  ['78401', 27.8, -97.4, 'TX'],
  ['78701', 30.27, -97.74, 'TX'],
  ['80202', 39.75, -105.0, 'CO'],
  ['85004', 33.45, -112.07, 'AZ'],
  ['90012', 34.07, -118.24, 'CA'],
  ['98101', 47.61, -122.34, 'WA'],
];

const demoZips: Readonly<Record<string, DemoZip>> = Object.freeze(
  Object.fromEntries(
    ZIP_ROWS.map(([zip, lat, lon, state]) => [zip, { lat, lon, state, source: CENSUS_SOURCE }]),
  ),
);

// ---------------------------------------------------------------------------------------------
// Demo shelter list. FICTIONAL. Names and addresses match no real place. Each point is a small fixed
// offset (a few miles) from a verified ZIP point above: Houston (77002), Miami (33130) and
// New Orleans (70112).
// ---------------------------------------------------------------------------------------------
const SHELTER_SPECS: readonly (readonly [
  id: string,
  anchorZip: string,
  dLat: number,
  dLon: number,
  address: string,
  capacity: string,
])[] = [
  ['HOU-1', '77002', 0.04, -0.03, '100 Example St', 'Demo capacity: 150 people'],
  ['HOU-2', '77002', -0.05, 0.06, '200 Sample Ave', 'Demo capacity: 300 people'],
  ['HOU-3', '77002', 0.08, 0.07, '300 Placeholder Rd', 'Demo capacity: 220 people'],
  ['MIA-1', '33130', 0.03, 0.04, '400 Example St', 'Demo capacity: 180 people'],
  ['MIA-2', '33130', -0.04, -0.03, '500 Sample Ave', 'Demo capacity: 250 people'],
  ['MIA-3', '33130', 0.07, -0.06, '600 Placeholder Rd', 'Demo capacity: 120 people'],
  ['NOL-1', '70112', 0.04, 0.03, '700 Example St', 'Demo capacity: 200 people'],
  ['NOL-2', '70112', -0.05, -0.04, '800 Sample Ave', 'Demo capacity: 140 people'],
  ['NOL-3', '70112', 0.06, -0.07, '900 Placeholder Rd', 'Demo capacity: 260 people'],
];

function buildShelters(): Shelter[] {
  return SHELTER_SPECS.map(([id, zip, dLat, dLon, address, capacity]) => {
    const anchor = demoZips[zip];
    if (anchor === undefined) throw new Error(`Shelter ${id} has no anchor ZIP ${zip}`);
    return {
      id,
      name: `Demo Shelter ${id}`,
      address,
      lat: Math.round((anchor.lat + dLat) * 100) / 100,
      lon: Math.round((anchor.lon + dLon) * 100) / 100,
      capacity,
    };
  });
}

const messages: Messages = {
  firstUse:
    'Blackout Line gives official weather alerts. It does not replace emergency services. Call {emergency} in an emergency.',
  menuSms:
    'Blackout Line. Send a ZIP for alerts. SHELTER: nearest shelter. OK: tell your family you are OK. HELP: tell your family you need help. FAMILY: your list. SIMULATE: practice mode. This line does not replace emergency services. Call {emergency} in an emergency. {official}',
  unrecognized: 'Sorry, I did not get that. Try 77002, SHELTER or OK. Send MENU for options.',
  errorReply: 'That did not work. Try again. Send MENU for options. {official}',
  askZip: 'Send a 5-digit US ZIP, for example 77002. {official}',
  alertsNone:
    'No active alerts found for {zip} as of {time}. {source} This is not a guarantee of safety. {official}',
  alertsUnknownZip:
    'ZIP {zip} is not covered by this demo line yet. Check the digits. Listen to local radio or call local officials. {official}',
  alertsUnavailable:
    'Could not check alerts for {zip}. Listen to local radio or call local officials. Send {zip} to try again. {official}',
  alertsAge: 'Checked {n} min ago.',
  alertsMore: 'More alerts: {n}. Send NEXT.',
  alertsNoMore: 'No more alerts. {official}',
  ussdHint: 'Full text: SMS your ZIP.',
  shelterGo:
    'Go to {name}, {address}. {distance} miles. {notice} Call {info} or local officials for real shelters. {official}',
  shelterNone:
    'No demo shelter is near {zip}. {notice} Call {info} or local officials for real shelters. {official}',
  helpDanger: 'If you are in danger call {emergency}.',
  checkInOk: "{sender} says: I'm OK. Reply STOP to stop these messages.",
  checkInHelp:
    'Try to call {sender} now. {sender} says: I need help. If it is an emergency call {emergency}. Reply STOP to stop these messages.',
  invitation:
    "{asker} asked to add this number to a family safety list on Blackout Line ({code}). You would get their I'm OK and I need help texts. Reply YES to agree. Reply NO or STOP to block. If you do nothing, nothing is sent.",
  unrecognizedUssd: 'Not understood. Try 77002, SHELTER or OK. Send MENU.',
  errorReplyUssd: 'That did not work. Try again. {official}',
  askZipUssd: 'Send a 5-digit ZIP. {official}',
  zipBad: 'That is not a ZIP. Send 5 digits, for example 77002.',
  alertsNoneUssd: 'No alerts for {zip}. {source} Not a guarantee of safety. {official}',
  alertsUnknownZipUssd: 'ZIP {zip} is not covered yet. Listen to local radio or officials. {official}',
  alertsUnavailableUssd:
    'Could not check alerts for {zip}. Listen to local radio. Send {zip} to retry. {official}',
  shelterGoUssd: 'Go to {name}, {address}. {distance} mi. DEMO shelter list, not real. {official}',
  shelterNoneUssd: 'No demo shelter near {zip}. DEMO shelter list, not real. {official}',
  ciSent: 'Sent to {sent} of {total} people.',
  ciFailed: '{n} did not get it.',
  ciPending: '{n} have not said YES yet.',
  ciNone: 'Nobody was sent your message. Send FAMILY ADD number name to add family. {official}',
  ciNoneUssd: 'Nobody was sent your message. Add family by SMS: FAMILY ADD. {official}',
  ciLimit: 'Too many {kind} messages this hour. Try again later. {official}',
  ciUnavailable: 'Family messages are not available now. {official}',
  ciPreview: 'Would send to {names}. Nothing was sent.',
  ciPreviewUssd: 'Would send to {n} people. Nothing was sent.',
  ciPreviewNone: 'You have no family to send to. Nothing was sent.',
  ciConfirmOk: "Send I'M OK to {n} people?",
  ciConfirmHelp: 'Send HELP to {n} people?',
  ciCancelled: 'Cancelled. Nothing was sent. Send MENU for options.',
  famUsage: 'Send FAMILY LIST, FAMILY ADD number name, FAMILY REMOVE number, or FAMILY NAME yourname.',
  famEmpty: 'No family yet. Send FAMILY ADD 2025550123 Mom to add one.',
  famList: 'Family list:\n{items}',
  famListMoreUssd: 'More: SMS FAMILY LIST.',
  famAdded: 'Invitation sent to {label}. They must reply YES before they get your messages.',
  famBadPhone: 'That number is not valid. Use 10 digits, for example FAMILY ADD 2025550123 Mom.',
  famBadLabel: 'Use a name of 1 to 20 letters or digits.',
  famOwn: 'That is your own number.',
  famDuplicate: 'That number is already on your list.',
  famFull: 'Your list is full ({max}). Send FAMILY REMOVE number first.',
  famRecent: 'You invited that number recently. Try again in 7 days.',
  famCannot: 'That number cannot be added. Try another.',
  famTooMany: 'Too many invitations today. Try again tomorrow.',
  famInviteFailed: 'Could not send the invitation. Try again later.',
  famUnavailable: 'Family messages are not available now. {official}',
  famRemoved: 'Removed {label}. They will get no more messages.',
  famRemoveBad: 'No such number on your list. Send FAMILY LIST.',
  famName: 'Done. Your family will see you as {label}.',
  famNameBad: 'Use a name of 1 to 20 letters or digits.',
  yesDone: 'Done. You will get check-ins from {n} contact(s). Reply STOP at any time to stop.',
  yesNone: 'Nothing to confirm. Send MENU for options.',
  noDone: 'Done. You will not get these messages. Send MENU for options.',
  ownerConfirm: '{label} replied YES. They will get your OK and HELP messages.',
  ussdRootTitle: 'Not an emergency service. Call 911. Follow official instructions.',
  ussdRootTitleSim: 'Call 911. Follow official instructions.',
  promptZip: 'Send your 5-digit ZIP.',
  promptAdd: 'Send number and name, e.g. 2025550123 Mom',
  promptRemove: 'Send the list number to remove.',
  promptName: 'Send your name for family messages.',
  simPrefix: 'SIMULATION ONLY.',
  simSuffix: 'Not real. Send SIMULATE OFF to end.',
  simUssd: 'SIMULATION ONLY',
  simOn: 'Simulation on for {minutes} min. Send a ZIP for a fake storm alert.',
  simOff: 'Simulation ended. These were not real alerts.',
  simNoFamily: 'Not available in simulation. Send SIMULATE OFF first.',
};

// One bilingual-free, GSM-7 text per ProcessorCopy field, at most 160 characters. None says HELP
// for options, because HELP means "I need help" in this app.
const processorCopy: Partial<ProcessorCopy> = {
  stopped: 'You are unsubscribed from Blackout Line. Send START to join again. Call 911 in an emergency.',
  notSubscribed: 'You are not subscribed. Send START to join. Call 911 in an emergency.',
  deleted: 'Your data is erased. Send START to begin again. Call 911 in an emergency.',
  resubscribed: 'Welcome back. Send MENU for options. Call 911 in an emergency.',
  unrecognized: 'Sorry, I did not get that. Try 77002, SHELTER or OK. Send MENU for options.',
  nothingMore: 'Nothing more to send. Send MENU for options.',
  done: 'Done. Send MENU for options.',
};

// Replaces the kit's own error texts that say "Send HELP for options" (K2).
const errorCopy: ErrorCopy = {
  generic: 'Something went wrong. Try again. Send MENU for options.',
  invalidInput: 'That did not work. Send MENU for options.',
  unavailable: 'Service briefly unavailable. Try again in a moment. Listen to local radio for alerts.',
  rateLimited: 'Too many messages. Wait 1 min and try again.',
  unknownTool: 'That is not available. Try again or send MENU for options.',
  toolFailed: 'Something went wrong. Try again in a moment. Send MENU for options.',
};

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const blackoutConfig = {
  id: 'blackout-line' as const,
  name: 'Blackout Line' as const,
  ussdCode: '*385#',
  shortCode: '38500',
  ussdOpenText: 'MENU',
  firstSms: 'ALERTS',

  /** Sent to api.weather.gov. A generic app name and version: no email, no name, no phone, no link. */
  userAgent: 'BlackoutLine/1.0 (GhostLineKit open source)',

  /** The honest source line for each kind of data (Requirements 2.5, 3.4, 8.2). */
  sources: {
    live: { line: 'Source: US National Weather Service.', noInstruction: 'NWS gave no instruction.' },
    demo: { line: 'Source: DEMO data, not live NWS.', noInstruction: 'This demo alert has no instruction.' },
    simulation: {
      line: 'Source: SIMULATION, not a real alert.',
      noInstruction: 'This simulated alert has no instruction.',
    },
  } satisfies Record<SourceKind, { line: string; noInstruction: string }>,
  officialLine: 'Follow official instructions.',
  /** Generic safety line by severity, used only when an alert has no instruction. */
  generic: {
    Extreme: 'Take this seriously and get to a safe place now.',
    Severe: 'Take this seriously and be ready to act.',
    Moderate: 'Stay alert and be ready to act.',
    Minor: 'Stay alert and watch for changes.',
    Unknown: 'Stay alert and watch for changes.',
  } satisfies Record<Severity, string>,

  emergencyNumber: '911',
  /** Phone line for real shelters. */
  infoNumber: '211',
  shelterLabel: 'DEMO shelter list, not real. Do not travel to it.',

  limits: {
    familyMax: 5,
    invitesPerDay: 5,
    invitesPerRecipientPerDay: 2,
    inviteTtlMs: 7 * DAY_MS,
    inviteRepeatMs: 7 * DAY_MS,
    okPerHour: 3,
    helpPerHour: 6,
    hourMs: HOUR_MS,
    dayMs: DAY_MS,
    dedupeMs: 30_000,
    sendTries: 3,
    reverseIndexMax: 20,
    cacheMs: 120_000,
    staleMaxMs: 15 * 60_000,
    fetchTimeoutMs: 8_000,
    maxAlerts: 10,
    /** Most summaries on one page. */
    pageSize: 3,
    /** Segments one summary may use on SMS and web. */
    perAlertSegments: 2,
    shelterMaxMiles: 50,
    simulationMs: HOUR_MS,
    /** The first characters of an alert's action that are always kept. */
    minActionChars: 40,
    labelMax: 20,
  },

  words: {
    ok: ['OK', 'IM OK', "I'M OK", 'I AM OK'],
    help: ['HELP', 'NEED HELP', 'I NEED HELP'],
    alerts: ['ALERTS', 'ALERT', 'WEATHER'],
    shelter: ['SHELTER'],
    next: ['NEXT'],
    family: ['FAMILY'],
    simulate: ['SIMULATE'],
    exit: ['EXIT'],
    yes: ['YES'],
    no: ['NO'],
    menu: ['MENU'],
  },

  intentNames: [
    'menu',
    'alerts',
    'next',
    'shelter',
    'checkin_ok',
    'checkin_help',
    'family',
    'simulate',
    'yes',
    'no',
    'choice',
    'freetext',
  ],
  intentTool: {
    menu: 'menu',
    alerts: 'alerts',
    next: 'alerts_next',
    shelter: 'shelter',
    checkin_ok: 'checkin',
    checkin_help: 'checkin',
    family: 'family',
    simulate: 'simulate',
    yes: 'consent',
    no: 'consent',
    choice: 'step',
    freetext: 'step',
  } as Record<string, string>,

  /** The two demo-feed ZIPs (77002 Houston with alerts, 80202 Denver without) and the Simulation ZIP. */
  demo: { alertsZip: '77002', noAlertsZip: '80202', simulationZip: '77002' },
  /** Used by SHELTER in Simulation when the ZIP is not in the table. Same point as ZIP 77002 (Houston). */
  simulationPoint: { lat: 29.76, lon: -95.37 },

  demoZips,
  shelters: buildShelters(),
  /** Status words in `FAMILY LIST`. */
  statusWords: { confirmed: 'confirmed', pending: 'pending', declined: 'declined', removed: 'removed' },
  /** USSD menu labels. */
  menu: {
    root: ['Alerts', 'Shelter', "I'm OK", 'I need help', 'Family'],
    family: ['List', 'Add', 'Remove', 'My name'],
    confirm: ['Send', 'Cancel'],
    back: 'Back',
    exit: 'Exit',
    menu: 'Menu',
    familyTitle: 'Family',
  },
  /** Shown short on USSD: the label for the demo shelter list. */
  shelterLabelUssd: 'DEMO shelter list, not real.',

  copy: messages,
  processorCopy,
  /** Static next step on replies that continue the conversation. At most 40 characters. */
  nextStep: 'Send MENU for options',
  errorCopy,
};

export type BlackoutConfig = typeof blackoutConfig;

/** The summary settings for one kind of data. */
export function summaryCtx(config: BlackoutConfig, kind: SourceKind): SummaryCtx {
  return {
    sourceLine: config.sources[kind].line,
    officialLine: config.officialLine,
    noInstruction: config.sources[kind].noInstruction,
    generic: config.generic,
    minActionChars: config.limits.minActionChars,
  };
}
