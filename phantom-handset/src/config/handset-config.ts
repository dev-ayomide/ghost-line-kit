import type { HandsetKey } from '../keypad/compose';
import type { LcdSize } from '../lcd/paginate';

/**
 * Handset_Config: every user-visible string, the LCD size, the multi-tap table
 * and the App_Profiles live here (R2.2, R7, R15).
 *
 * Rules for copy:
 * - Anything shown on the LCD (menus, errors, soft keys, hints) is short, plain,
 *   says what to do next, and has no spooky wording and no emoji.
 * - Halloween wording is allowed only in `copy.landing`.
 * - No stack traces or internal IDs in any message.
 */

export interface AppProfile {
  /** A string, so a third app is a config entry and needs no UI change. */
  id: 'oja-ghost' | 'blackout-line' | (string & {});
  name: string;
  /** Placeholder, confirm with the app specs. */
  ussdCode: string;
  /** Text sent when only the bare service code is dialled. */
  ussdOpenText: string;
  /** Placeholder, confirm with the app specs. */
  smsShortCode: string;
  tagline: string;
  /** Sample first message shown in "try this". */
  helloSms: string;
  /** Quick_Start_Chips for this app, in order. A dial chip uses the app's own `ussdCode`. */
  chips: readonly ChipDef[];
}
/** One chip as written in config. Text chips hold the message to send. */
export type ChipDef = { id: string; kind: 'text'; text: string } | { id: string; kind: 'dial' };

export interface HandsetConfig {
  lcd: LcdSize;
  dialMaxLen: number;
  multitap: { timeoutMs: number; letters: Record<HandsetKey, string> };
  fakeFrom: string;
  fakeFromMasked: string;
  moreHint: string;
  apps: readonly AppProfile[];
  copy: {
    demoLabel: string;
    scriptedLabel: string;
    errors: {
      offline: string;
      server: string;
      rejected: string;
      unknownCode: string;
      sessionEnded: string;
      /** Placeholder: {seconds}. Filled from the server's rate-limit window. */
      rateLimited: string;
      /** Used when the window is not known yet. */
      rateLimitedUnknown: string;
      fixtureInvalid: string;
      noMatch: string;
    };
    menus: {
      homeTitle: string;
      appsTitle: string;
      dialTitle: string;
      ussdTitle: string;
      messagesTitle: string;
      inboxTitle: string;
      messageTitle: string;
      composeTitle: string;
      sentTitle: string;
      settingsTitle: string;
      messagesItems: { inbox: string; sent: string; compose: string };
      homeItems: { apps: string; dial: string; messages: string; settings: string };
      settingsItems: { liveMode: string; scriptedMode: string; splitView: string; sound: string; reset: string };
      empty: { inbox: string; sent: string };
      busy: string;
      sending: string;
      newMessage: string;
      /** Compose counter. Placeholders: {chars} and {segments}. */
      counter: string;
    };
    softKeys: {
      select: string;
      back: string;
      menu: string;
      options: string;
      send: string;
      more: string;
      ok: string;
      reply: string;
      clear: string;
      call: string;
      end: string;
      /** Soft key on the offline notice: switch to scripted mode. */
      scripted: string;
    };
    toolbar: {
      label: string;
      scriptedMode: string;
      sound: string;
      reset: string;
      useScripted: string;
    };
    phone: {
      /** Invented badge name on the casing, not a real trademark. */
      brand: string;
      phoneLabel: string;
      lcdUnread: string;
      signalLabel: string;
      keypadLabel: string;
      navLabel: string;
      softLeftName: string;
      softRightName: string;
      navNames: { up: string; down: string; left: string; right: string; select: string };
      keyNames: { star: string; hash: string; space: string };
      announcerPolite: string;
      announcerAlert: string;
      busyLabel: string;
    };
    keyboardHelp: {
      title: string;
      close: string;
      openButton: string;
      skipToPhone: string;
      rows: readonly { keys: string; action: string }[];
      exceptionsTitle: string;
      exceptions: readonly string[];
    };
    landing: {
      title: string;
      pitch: string;
      subPitch: string;
      tryIt: string;
      hero: {
        /** The app and fixture steps the hero replays, in order. Replies come from the fixture. */
        appId: string;
        steps: readonly { kind: 'ussd' | 'sms'; input: string }[];
        label: string;
        play: string;
        pause: string;
        replay: string;
        transcriptLabel: string;
        /** Placeholders: {input}. */
        youSent: string;
        reply: string;
      };
      stats: {
        text: string;
        ownPercent: number;
        usePercent: number;
        ownLabel: string;
        useLabel: string;
        sourceLabel: string;
        source: string;
        /** Where a reader can check the numbers. */
        sourceUrl: string;
      };
      built: {
        title: string;
        specsLabel: string;
        requirementsLabel: string;
        testsLabel: string;
        /** What the numbers are. Placeholder: none. */
        note: string;
        linksLabel: string;
        links: readonly { id: string; label: string; url: string }[];
      };
      graveyardTitle: string;
      graveyardIntro: string;
      tombstones: readonly {
        kind: 'brick' | 'flip' | 'cracked' | 'pager';
        name: string;
        epitaph: string;
      }[];
      whyTitle: string;
      cards: readonly { id: string; title: string; text: string }[];
      footer: {
        repoLabel: string;
        repoUrl: string;
        quickStartLabel: string;
        quickStartUrl: string;
        licenseNote: string;
      };
    };
    trace: {
      panelTitle: string;
      empty: string;
      splitToggle: string;
      activeMarker: string;
      eventTypes: { reasoning: string; tool_call: string; tool_result: string };
      /** Decorative glyph per event type (aria-hidden); the text label carries the meaning. */
      eventGlyphs: { reasoning: string; tool_call: string; tool_result: string };
      listLabel: string;
      current: string;
      tool: string;
      input: string;
      result: string;
      ok: string;
      failed: string;
      /** Placeholder: {ms}. */
      duration: string;
      /** Placeholder: {seconds}. */
      relativeTime: string;
      /** Summary line of the collapsible raw details under each step. */
      rawDetails: string;
      /** One plain-English line per step (see src/trace/traceLabel.ts). */
      plain: {
        /** Label per tool name. */
        tools: Readonly<Record<string, string>>;
        toolFallback: string;
        resultOk: string;
        resultFailed: string;
        /** First match wins. `{1}` is the first capture group, which holds letters and spaces only. */
        reasoning: readonly { pattern: RegExp; label: string }[];
        reasoningFallback: string;
      };
    };
    chips: {
      groupLabel: string;
      /** Placeholder: {code}. */
      dialLabel: string;
      /** Shown while a request is in flight. */
      busyHint: string;
      /** Shown in scripted mode for a chip that the loaded replay has no answer for. */
      scriptedHint: string;
    };
    switcher: { label: string };
    stage: {
      label: string;
      replayBanner: string;
      replayFrameLabel: string;
    };
    autoplay: {
      groupLabel: string;
      start: string;
      stop: string;
      speed: string;
      fixture: string;
      /** Placeholder: {speed}. */
      speedValue: string;
      statusIdle: string;
      statusRunning: string;
      statusStopped: string;
      statusDone: string;
      liveHint: string;
      switchToScripted: string;
      noFixtures: string;
    };
  };
}

/** Repo URL from `git remote origin`. Change here if the repo moves. */
const REPO_URL = 'https://github.com/dev-ayomide/ghost-line-kit';

export const handsetConfig = {
  lcd: { rows: 6, cols: 16 },
  dialMaxLen: 40,
  multitap: {
    timeoutMs: 1000,
    // Standard keypad. Every character is GSM-7.
    letters: {
      '1': ".,?!'1",
      '2': 'abc2',
      '3': 'def3',
      '4': 'ghi4',
      '5': 'jkl5',
      '6': 'mno6',
      '7': 'pqrs7',
      '8': 'tuv8',
      '9': 'wxyz9',
      '0': ' 0',
      '*': '*',
      '#': '#',
      clear: '',
    },
  },
  // Not a real subscriber: Nigerian numbers have no leading 0 after +234.
  fakeFrom: '+2340000005678',
  fakeFromMasked: '+234******5678',
  moreHint: 'Reply MORE',

  apps: [
    {
      id: 'oja-ghost',
      name: 'Oja Ghost',
      // Demo code for the handset, not a registered telco code (oja-ghost spec, requirement 1.3)
      ussdCode: '*384#',
      ussdOpenText: 'MENU',
      // Demo short code for the handset, not a registered telco short code (oja-ghost spec, requirement 1.3)
      smsShortCode: '38400',
      tagline: 'Prices, your debt book and reminders.',
      helloSms: 'Hi',
      chips: [
        { id: 'price', kind: 'text', text: 'price rice mile12' },
        { id: 'owes', kind: 'text', text: 'how much does bola owe' },
        { id: 'add', kind: 'text', text: 'Bola owes me 5000' },
        { id: 'dial', kind: 'dial' },
      ],
    },
    {
      id: 'blackout-line',
      name: 'Blackout Line',
      // Demo code for the handset, not a registered telco code (blackout-line spec, requirement 1.7)
      ussdCode: '*385#',
      ussdOpenText: 'MENU',
      // Demo short code for the handset, not a registered telco short code (blackout-line spec, requirement 1.7)
      smsShortCode: '38500',
      tagline: 'Official alerts, shelters and I\'m OK check-ins.',
      helloSms: 'ALERTS',
      chips: [
        { id: 'zip', kind: 'text', text: '77002' },
        { id: 'shelter', kind: 'text', text: 'SHELTER' },
        { id: 'simulate', kind: 'text', text: 'SIMULATE' },
        { id: 'dial', kind: 'dial' },
      ],
    },
  ],

  copy: {
    demoLabel: 'Demo: no SIM, no real telco',
    scriptedLabel: 'Scripted replay',

    errors: {
      offline: "Can't reach the server. Try again, or use scripted mode.",
      server: 'Something went wrong. Try again.',
      rejected: 'Message not accepted. Check it and try again.',
      unknownCode: 'Code not recognised. Check the number and dial again.',
      sessionEnded: 'Session ended. Dial the code again to restart.',
      rateLimited: 'Too many messages. Wait {seconds} seconds and try again.',
      rateLimitedUnknown: 'Too many messages. Wait a little and try again.',
      fixtureInvalid: 'Replay file is not valid. Fix it or use live mode.',
      noMatch: 'No scripted reply for that. Try one of these:',
    },

    menus: {
      homeTitle: 'Home',
      appsTitle: 'Apps',
      dialTitle: 'Dial',
      ussdTitle: 'Service',
      messagesTitle: 'Messages',
      inboxTitle: 'Inbox',
      messageTitle: 'Message',
      composeTitle: 'Write',
      sentTitle: 'Sent',
      settingsTitle: 'Settings',
      messagesItems: { inbox: 'Inbox', sent: 'Sent', compose: 'Write message' },
      homeItems: { apps: 'Apps', dial: 'Dial a code', messages: 'Messages', settings: 'Settings' },
      settingsItems: {
        liveMode: 'Live mode',
        scriptedMode: 'Scripted mode',
        splitView: 'Split view',
        sound: 'Sound',
        reset: 'Reset phone',
      },
      empty: { inbox: 'No messages', sent: 'Nothing sent' },
      busy: 'Please wait',
      sending: 'Sending',
      newMessage: 'New',
      counter: 'Chars: {chars}\nSMS: {segments}',
    },

    softKeys: {
      select: 'Select',
      back: 'Back',
      menu: 'Menu',
      options: 'Options',
      send: 'Send',
      more: 'MORE',
      ok: 'OK',
      reply: 'Reply',
      clear: 'Clear',
      call: 'Call',
      end: 'End',
      scripted: 'Scripted',
    },

    toolbar: {
      label: 'Phone tools',
      scriptedMode: 'Scripted mode',
      sound: 'Sound',
      reset: 'Reset phone',
      useScripted: 'Use scripted mode',
    },

    phone: {
      brand: 'GHOSTEL',
      phoneLabel: 'Phantom Handset, a feature phone emulator',
      lcdUnread: 'New',
      signalLabel: 'Signal',
      keypadLabel: 'Phone keypad',
      navLabel: 'Navigation key',
      softLeftName: 'Left soft key',
      softRightName: 'Right soft key',
      navNames: { up: 'Up', down: 'Down', left: 'Left', right: 'Right', select: 'Select' },
      keyNames: { star: 'star', hash: 'hash', space: 'space' },
      announcerPolite: 'Screen text',
      announcerAlert: 'Error',
      busyLabel: 'Working',
    },

    keyboardHelp: {
      title: 'Keyboard help',
      close: 'Close',
      openButton: 'Keyboard help',
      skipToPhone: 'Skip to phone',
      rows: [
        { keys: '0-9, *, #', action: 'Press a keypad key' },
        { keys: 'Enter', action: 'Call, or the middle soft key' },
        { keys: 'Escape', action: 'End' },
        { keys: 'Backspace', action: 'Clear' },
        { keys: 'Arrow keys', action: 'Navigation key' },
        { keys: 'F1 / F2', action: 'Left / right soft key' },
        { keys: 'F4', action: 'Toggle split view' },
        { keys: '?', action: 'Show this help' },
      ],
      exceptionsTitle: 'Exceptions',
      exceptions: [
        'Enter or Space on a focused button presses that button.',
        'On the Write screen, the keyboard types the characters you press. Keypad buttons use multi-tap.',
        'F4 toggles the split view.',
      ],
    },

    landing: {
      title: 'Ghost Line Kit',
      pitch: 'Any phone, any outage, no one left behind',
      subPitch: 'AI agents that answer by SMS and USSD on a $10 feature phone with no internet.',
      tryIt: 'Try it yourself',
      hero: {
        appId: 'oja-ghost',
        steps: [
          { kind: 'ussd', input: '*384#' },
          { kind: 'ussd', input: '1' },
          { kind: 'ussd', input: '2' },
        ],
        label: 'Demo of Oja Ghost on a feature phone',
        play: 'Play demo',
        pause: 'Pause demo',
        replay: 'Replay demo',
        transcriptLabel: 'Demo conversation',
        youSent: 'You dial or send:',
        reply: 'The phone shows:',
      },
      stats: {
        // Source: ITU Facts and Figures 2023, "Mobile phone ownership". For the Africa region it says
        // 63 per cent of the population own a mobile phone and 37 per cent use the Internet.
        // https://www.itu.int/itu-d/reports/statistics/2023/10/10/ff23-mobile-phone-ownership/
        // Checked against the page on 2026-11-29. Newer ITU editions give other numbers.
        text: 'In Africa, 63% of people own a mobile phone, but only 37% use the internet.',
        ownPercent: 63,
        usePercent: 37,
        ownLabel: 'own a mobile phone',
        useLabel: 'use the internet',
        sourceLabel: 'Source',
        source: 'ITU 2023',
        sourceUrl: 'https://www.itu.int/itu-d/reports/statistics/2023/10/10/ff23-mobile-phone-ownership/',
      },
      built: {
        title: 'How it was built',
        specsLabel: 'specs',
        requirementsLabel: 'requirements',
        testsLabel: 'test cases declared in the repo',
        note: 'Counted from the repository files when this page was built.',
        linksLabel: 'How it was built: links',
        links: [
          { id: 'specs', label: 'Read the specs', url: `${REPO_URL}/tree/main/.kiro/specs` },
          { id: 'writeup', label: 'Read the write-up', url: `${REPO_URL}/blob/main/docs/submission/kiro-writeup.md` },
          { id: 'repo', label: 'See the repository', url: REPO_URL },
        ],
      },
      graveyardTitle: 'The graveyard of dead phones',
      graveyardIntro: 'Smartphones fall back to plain SMS when the data goes. Try the one phone that never died.',
      tombstones: [
        { kind: 'brick', name: 'Brick phone', epitaph: 'Here lies the feature phone. Still working.' },
        { kind: 'flip', name: 'Flip phone', epitaph: 'Here lies the data plan. Gone at midnight.' },
        { kind: 'cracked', name: 'Smartphone with a cracked screen', epitaph: 'Here lies Wi-Fi. Lost in the storm.' },
        { kind: 'pager', name: 'Pager', epitaph: 'Here lies the app store. Never had signal.' },
      ],
      whyTitle: 'Why this exists',
      cards: [
        {
          id: 'oja-ghost',
          title: 'Oja Ghost',
          text: 'A Lagos market trader assistant. Prices, a debt book and reminders, in English and Nigerian Pidgin.',
        },
        {
          id: 'blackout-line',
          title: 'Blackout Line',
          text: 'A disaster-mode line. Official alerts with their source, shelters and family check-ins.',
        },
        {
          id: 'kit',
          title: 'The kit',
          text: 'An open-source skeleton for SMS and USSD agents. A new app is a config file, a few tools and a menu.',
        },
      ],
      footer: {
        repoLabel: 'Source on GitHub',
        repoUrl: REPO_URL,
        quickStartLabel: 'Quick start',
        quickStartUrl: `${REPO_URL}#readme`,
        licenseNote: 'MIT licence. Built for Kiroween 2026.',
      },
    },

    trace: {
      panelTitle: 'What the agent is doing',
      empty: 'No trace for this message',
      splitToggle: 'Split view',
      activeMarker: 'Shown on phone',
      eventTypes: { reasoning: 'Reasoning', tool_call: 'Tool call', tool_result: 'Tool result' },
      eventGlyphs: { reasoning: '\u25C7', tool_call: '\u25B6', tool_result: '\u25C0' },
      listLabel: 'Reasoning and tool calls, in order',
      current: 'Current',
      tool: 'Tool',
      input: 'Input',
      result: 'Result',
      ok: 'ok',
      failed: 'failed',
      duration: '{ms} ms',
      relativeTime: '+{seconds} s',
      rawDetails: 'Raw details',
      plain: {
        tools: {
          menu: 'Showing the menu',
          help: 'Showing help',
          step: 'Following your menu choice',
          price: 'Looking up a price',
          report_price: 'Saving a price you reported',
          ledger: 'Updating your debt book',
          book: 'Reading your debt book',
          remind: 'Setting a reminder',
          reminders: 'Listing your reminders',
          language: 'Changing the language',
          alerts: 'Fetching official alerts',
          alerts_next: 'Fetching more alerts',
          shelter: 'Finding a shelter',
          checkin: 'Recording an I\'m OK check-in',
          family: 'Updating your family list',
          simulate: 'Switching simulation mode',
          consent: 'Saving your consent',
        },
        toolFallback: 'Running a step',
        resultOk: 'Got the answer',
        resultFailed: 'That step failed',
        reasoning: [
          { pattern: /^Keyword ([A-Za-z]{1,12}) handled$/, label: 'Handling the {1} command' },
          { pattern: /^Rate limit reached$/, label: 'Too many messages, so this one was held back' },
          { pattern: /^Sending the rest of a long reply$/, label: 'Sending the rest of a long reply' },
          { pattern: /^Understood as "([A-Za-z_ ]{1,30})"$/, label: 'Understood your message as "{1}"' },
          { pattern: /^Not understood/, label: 'Did not understand, so suggesting HELP' },
        ],
        reasoningFallback: 'Working on it',
      },
    },
    chips: {
      groupLabel: 'Try an example',
      dialLabel: 'Dial {code}',
      busyHint: 'Waiting for the reply.',
      scriptedHint: 'Needs live mode.',
    },
    switcher: { label: 'Choose an app' },
    stage: {
      label: 'Phone stage',
      replayBanner: 'Scripted replay, not a live alert',
      replayFrameLabel: 'Scripted replay frame',
    },
    autoplay: {
      groupLabel: 'Autoplay',
      start: 'Start autoplay',
      stop: 'Stop autoplay',
      speed: 'Speed',
      fixture: 'Replay',
      speedValue: '{speed}x',
      statusIdle: 'Autoplay is ready.',
      statusRunning: 'Autoplay is running.',
      statusStopped: 'Autoplay stopped.',
      statusDone: 'Autoplay finished.',
      liveHint: 'Autoplay needs scripted mode.',
      switchToScripted: 'Switch to scripted mode',
      noFixtures: 'No replay files loaded.',
    },
  },
} as const satisfies HandsetConfig;
