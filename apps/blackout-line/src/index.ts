// blackout-line entry point: createBlackoutLine builds the app object the Phantom Handset loads.
// Apps import only from '@ghostline/kit', never from kit internals.
import {
  createLogger,
  MemoryStore,
  RateLimiter,
  SystemClock,
  type ChannelAdapter,
  type Clock,
  type ErrorCopy,
  type LlmProvider,
  type MessageProcessorConfig,
  type ProcessorCopy,
  type SafeLogger,
  type Store,
  type Tool,
} from '@ghostline/kit';
import { blackoutConfig } from './app.config.ts';
import { checkConfig } from './check-config.ts';
import { BlackoutRuleProvider } from './provider.ts';
import { eraseUserData } from './erase.ts';
import type { ShelterSource, ToolDeps } from './context.ts';
import { buildTools } from './tools.ts';
import type { FetchAlerts } from './sources.ts';
import { locateZipFromTable, type LocateZip } from './zip.ts';

export type { FetchAlerts } from './sources.ts';
export type { LocateZip } from './zip.ts';
export type { ShelterSource } from './context.ts';
export type { Shelter } from './geo.ts';

export interface BlackoutLineDeps {
  /**
   * Defaults to a fresh MemoryStore. The Phantom Handset must pass the SAME store it gives the
   * MessageProcessor, so `isSubscribed` and `hasStopped` read the right `user:<phone>` record.
   */
  store?: Store;
  clock?: Clock;
  /** For family invitations and check-ins. Without it those tools say family messages are unavailable. */
  sms?: ChannelAdapter;
  /** Default: a MemoryStore-backed RateLimiter with the kit limits. */
  rateLimiter?: RateLimiter;
  logger?: SafeLogger;
  /** The only network path. Tests and demos pass a fake or nothing. */
  fetchAlerts?: FetchAlerts;
  /** Default: the demo ZIP table (about 33 ZIPs). Inject a full table for real coverage. */
  locateZip?: LocateZip;
  /** Default: the labelled demo shelter list. */
  shelters?: ShelterSource;
  /** Demo_Mode: answer from the demo feed, never call `fetchAlerts`. Default: true only when no `fetchAlerts` is given. */
  demo?: boolean;
}

export interface BlackoutLineApp {
  id: 'blackout-line';
  name: 'Blackout Line';
  tools: Tool[];
  intentNames: string[];
  copy: Partial<ProcessorCopy>;
  nextStep: string;
  /** Replaces the kit's own error texts that say "Send HELP for options" (K2). */
  errorCopy: ErrorCopy;
  buildToolCall: NonNullable<MessageProcessorConfig['buildToolCall']>;
  eraseUserData: (phoneNumber: string) => Promise<void>;
  llm: LlmProvider;
}

export function createBlackoutLine(deps: BlackoutLineDeps = {}): BlackoutLineApp {
  checkConfig();
  const config = blackoutConfig;
  const store = deps.store ?? new MemoryStore();
  const clock = deps.clock ?? new SystemClock();

  const toolDeps: ToolDeps = {
    store,
    clock,
    rateLimiter: deps.rateLimiter ?? new RateLimiter({ store, clock }),
    logger: deps.logger ?? createLogger(undefined),
    locateZip: deps.locateZip ?? locateZipFromTable,
    shelters: deps.shelters ?? {
      label: config.shelterLabel,
      ussdLabel: config.shelterLabelUssd,
      shelters: config.shelters,
    },
    demo: deps.demo ?? deps.fetchAlerts === undefined,
    config,
    ...(deps.sms === undefined ? {} : { sms: deps.sms }),
    ...(deps.fetchAlerts === undefined ? {} : { fetchAlerts: deps.fetchAlerts }),
  };

  const tools = buildTools(toolDeps);
  const toolNames = new Set(tools.map((t) => t.name));
  for (const name of config.intentNames) {
    const tool = config.intentTool[name];
    if (tool === undefined || !toolNames.has(tool)) {
      throw new Error(`blackout-line: intent ${name} has no tool`);
    }
  }

  return {
    id: 'blackout-line',
    name: 'Blackout Line',
    tools,
    intentNames: [...config.intentNames],
    copy: { ...config.processorCopy },
    nextStep: config.nextStep,
    errorCopy: { ...config.errorCopy },
    buildToolCall: (intent, ctx) => ({
      name: config.intentTool[intent.name] ?? 'step',
      input: { phoneNumber: ctx.phoneNumber, channel: ctx.channel, text: intent.rawMessage },
    }),
    eraseUserData: (phone) => eraseUserData(store, phone),
    llm: new BlackoutRuleProvider(),
  };
}
