/**
 * Builds the handler's dependencies from environment variables.
 * The only file in server/ that may use node:* (for randomUUID).
 */
import { randomUUID } from 'node:crypto';
import {
  Agent,
  BedrockProvider,
  DynamoStore,
  MemoryStore,
  MessageProcessor,
  RateLimiter,
  SessionStateMachine,
  SmsAdapter,
  SystemClock,
  UssdAdapter,
  ToolRegistry,
  createLogger,
} from '@ghostline/kit';
import type { ChannelAdapter, Clock, LlmProvider, SafeLogger, Store, TraceEvent } from '@ghostline/kit';
import type { HandsetTraceEvent } from '../shared/api.js';
import { getApps } from './apps.js';
import type { HandsetApp } from './apps.js';
import type { HandlerApp, HandlerDeps } from './handler.js';
import type { HookDeps } from './hooks.js';
import { watchLimits } from './limit-watch.js';
import { RecordingSms } from './recording-sms.js';
import { KeywordLlmProvider } from './stand-in.js';

/** True for 127.0.0.1, ::1 and localhost. An unset or empty host means the default (loopback). */
export function isLoopbackHost(host: string | undefined): boolean {
  if (host === undefined) return true;
  const h = host.trim().toLowerCase();
  return h === '' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h === 'localhost';
}

/** Optional overrides, used by tests to observe the shared store and clock. */
export interface SharedDeps {
  store?: Store;
  clock?: Clock;
  /** Where Blackout Line's family messages go. Default: a RecordingSms, which sends nothing. */
  sms?: ChannelAdapter;
  /** Fetch for the Africa's Talking SmsAdapter. Tests pass a fake, so nothing reaches the network. */
  fetch?: typeof fetch;
}

/** The USSD codes to show in docs and the start-up line. They do not route: the URL picks the app. */
export function ussdCodes(env: Record<string, string | undefined>): Record<string, string> {
  return {
    'oja-ghost': env['USSD_CODE_OJA_GHOST'] || DEFAULT_USSD_CODES['oja-ghost'],
    'blackout-line': env['USSD_CODE_BLACKOUT_LINE'] || DEFAULT_USSD_CODES['blackout-line'],
  };
}

/** Default USSD codes. Placeholders until registered with Africa's Talking. */
export const DEFAULT_USSD_CODES = { 'oja-ghost': '*384#', 'blackout-line': '*385#' } as const;
export function createDeps(env: Record<string, string | undefined>, shared: SharedDeps = {}): HandlerDeps {
  let store: Store;
  if (shared.store) {
    store = shared.store;
  } else if (env['HANDSET_STORE'] === 'dynamo') {
    const tableName = env['DYNAMO_TABLE_NAME'];
    if (!tableName) throw new Error('DYNAMO_TABLE_NAME is required when HANDSET_STORE=dynamo');
    const region = env['AWS_REGION'];
    store = new DynamoStore({ tableName, ...(region ? { region } : {}) });
  } else {
    store = new MemoryStore();
  }
  const clock: Clock = shared.clock ?? new SystemClock();
  const limitHits = new Map<string, true>();
  const logger = watchLimits(createLogger(env['NODE_ENV']), limitHits);
  const session = new SessionStateMachine({ store, clock });
  const rateLimiter = new RateLimiter({ store, clock });
  const llm: LlmProvider = env['HANDSET_LLM'] === 'bedrock' ? new BedrockProvider() : new KeywordLlmProvider();

  const traceEnabled = env['HANDSET_TRACE'] !== 'off';
  const collectors = new Map<string, HandsetTraceEvent[]>();
  const onTrace = (event: TraceEvent): void => {
    const { messageId, ...rest } = event;
    collectors.get(messageId)?.push(rest);
  };

  const buildProcessors = (list: HandsetApp[]): Map<string, HandlerApp> => {
    const out = new Map<string, HandlerApp>();
    for (const app of list) {
      const tools = new ToolRegistry(app.errorCopy ? { errorCopy: app.errorCopy } : {});
      app.tools.forEach((t) => tools.register(t));
      const agent = new Agent({ llm: app.llm ?? llm, tools, intentNames: app.intentNames });
      const processor = new MessageProcessor({
        store,
        session,
        agent,
        clock,
        rateLimiter,
        logger,
        ...(app.nextStep ? { nextStep: app.nextStep } : {}),
        ...(app.errorCopy ? { errorCopy: app.errorCopy } : {}),
        ...(app.copy ? { copy: app.copy } : {}),
        ...(app.buildToolCall ? { buildToolCall: app.buildToolCall } : {}),
        ...(app.renderOutput ? { renderOutput: app.renderOutput } : {}),
        ...(app.eraseUserData ? { eraseUserData: app.eraseUserData } : {}),
        ...(traceEnabled ? { onTrace } : {}),
      });
      out.set(app.id, { id: app.id, name: app.name, processor });
    }
    return out;
  };
  // The handset set sends no SMS (RecordingSms). The hook set below gets a real SmsAdapter.
  const apps = buildProcessors(getApps({ store, clock, sms: shared.sms ?? new RecordingSms() }));
  const hooks = buildHooks(env, shared, buildProcessors, getApps, store, clock, logger, limitHits);

  const host = env['HOST'];
  return {
    apps,
    collectors,
    limitHits,
    traceEnabled,
    logger,
    newId: () => randomUUID(),
    requireToken: host !== undefined && host.trim() !== '' && !isLoopbackHost(host),
    accessToken: env['HANDSET_ACCESS_TOKEN'],
    allowedOrigin: env['HANDSET_ALLOWED_ORIGIN'] || undefined,
    hooks,
  };
}

/**
 * Builds the Africa's Talking hook dependencies. Returns undefined (routes answer 503) unless
 * AT_USERNAME is `sandbox`: the hooks never reach the live Africa's Talking API by accident.
 * The hook app set shares the store, clock, session and rate limiter with the handset set.
 */
function buildHooks(
  env: Record<string, string | undefined>,
  shared: SharedDeps,
  buildProcessors: (list: HandsetApp[]) => Map<string, HandlerApp>,
  makeApps: typeof getApps,
  store: Store,
  clock: Clock,
  logger: SafeLogger,
  limitHits: Map<string, true>,
): HookDeps | undefined {
  if (env['AT_USERNAME'] !== 'sandbox') return undefined;
  const webhookSecret = env['WEBHOOK_SECRET'];
  const apiKey = env['AT_API_KEY'];
  const shortcode = env['AT_SHORTCODE'];
  const sms = new SmsAdapter({
    username: 'sandbox',
    ...(apiKey ? { apiKey } : {}),
    ...(shortcode ? { shortcode } : {}),
    ...(webhookSecret ? { webhookSecret } : {}),
    ...(shared.fetch ? { fetch: shared.fetch } : {}),
    clock,
  });
  const ussd = new UssdAdapter({ ...(webhookSecret ? { webhookSecret } : {}), clock });
  const apps = buildProcessors(makeApps({ store, clock, sms }));
  return { sms, ussd, apps, logger, newId: () => randomUUID(), done: (id) => void limitHits.delete(id) };
}
