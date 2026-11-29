// Test fakes: no test touches a network. The SMS channel records what it is asked to send.
import {
  MemoryStore,
  RateLimiter,
  TestClock,
  type ChannelAdapter,
  type OutboundMessage,
  type SafeLogger,
  type SendResult,
} from '@ghostline/kit';
import { blackoutConfig } from '../src/app.config.ts';
import type { ShelterSource, ToolDeps } from '../src/context.ts';
import { locateZipFromTable } from '../src/zip.ts';

/** A ChannelAdapter that records successful sends and can be told to fail a number a few times. */
export class FakeSms implements ChannelAdapter {
  readonly channel = 'sms' as const;
  /** Messages that were sent successfully. */
  sent: OutboundMessage[] = [];
  /** Every call to `send`, successful or not. */
  calls: OutboundMessage[] = [];
  /** How many more times each number fails before it succeeds. */
  failuresLeft = new Map<string, number>();
  /** Fail by throwing instead of returning `ok: false`. */
  throwOnFail = false;

  async send(message: OutboundMessage): Promise<SendResult> {
    this.calls.push(message);
    const left = this.failuresLeft.get(message.to) ?? 0;
    if (left > 0) {
      this.failuresLeft.set(message.to, left - 1);
      if (this.throwOnFail) throw new Error('network down');
      return { ok: false, error: 'delivery failed' };
    }
    this.sent.push(message);
    return { ok: true, messageId: `m${this.sent.length}` };
  }

  parseWebhook(): never {
    throw new Error('not used');
  }
  receiveDeliveryReport(): { ok: false; error: { code: string; message: string } } {
    return { ok: false, error: { code: 'UNSUPPORTED', message: 'not used' } };
  }
  onDeliveryStatus(): () => void {
    return () => {};
  }

  /** How many times each number was sent to successfully. */
  countsByNumber(): Map<string, number> {
    const out = new Map<string, number>();
    for (const m of this.sent) out.set(m.to, (out.get(m.to) ?? 0) + 1);
    return out;
  }
}

/** Records log lines so a test can check they hold no number, text or label. */
export function recordingLogger(): SafeLogger & { lines: unknown[] } {
  const lines: unknown[] = [];
  return {
    lines,
    info: (e) => void lines.push({ level: 'info', ...e }),
    error: (e) => void lines.push({ level: 'error', ...e }),
  };
}

/** A fake `fetchAlerts` that records its calls and answers with a scripted result. */
export function fakeFetch(answer: () => unknown = () => ({ type: 'FeatureCollection', features: [] })): {
  fn: NonNullable<ToolDeps['fetchAlerts']>;
  calls: { point: { lat: number; lon: number }; opts: { userAgent: string; timeoutMs: number } }[];
} {
  const calls: { point: { lat: number; lon: number }; opts: { userAgent: string; timeoutMs: number } }[] = [];
  return {
    calls,
    fn: async (point, opts) => {
      calls.push({ point, opts });
      return answer();
    },
  };
}

/** A store that can be told to fail writes to keys with a prefix. */
export class FaultyStore extends MemoryStore {
  failWritesWithPrefix: string | undefined;
  override async write<T>(key: string, value: T): Promise<void> {
    if (this.failWritesWithPrefix !== undefined && key.startsWith(this.failWritesWithPrefix)) {
      throw new Error('disk full');
    }
    return super.write(key, value);
  }
}

/** A store that remembers every key written, so a test can list what the app left behind. */
export class SpyStore extends MemoryStore {
  private readonly written = new Set<string>();
  override async write<T>(key: string, value: T): Promise<void> {
    this.written.add(key);
    return super.write(key, value);
  }
  /** Every `bl:` key that still holds a value, with that value. */
  async dump(prefix = 'bl:'): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const key of [...this.written].sort()) {
      if (!key.startsWith(prefix)) continue;
      const value = await this.read<unknown>(key);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }
}

export const START_MS = Date.UTC(2026, 10, 20, 15, 0, 0);

export interface Made {
  deps: ToolDeps;
  store: MemoryStore;
  clock: TestClock;
  sms: FakeSms;
  logger: ReturnType<typeof recordingLogger>;
}

/** Tool dependencies with in-memory fakes. Demo_Mode by default (no `fetchAlerts`). */
export function makeDeps(over: Partial<ToolDeps> & { store?: MemoryStore } = {}): Made {
  const store = over.store ?? new MemoryStore();
  const clock = (over.clock as TestClock | undefined) ?? new TestClock(START_MS);
  const sms = (over.sms as FakeSms | undefined) ?? new FakeSms();
  const logger = (over.logger as ReturnType<typeof recordingLogger> | undefined) ?? recordingLogger();
  const shelters: ShelterSource = over.shelters ?? {
    label: blackoutConfig.shelterLabel,
    ussdLabel: blackoutConfig.shelterLabelUssd,
    shelters: blackoutConfig.shelters,
  };
  const deps: ToolDeps = {
    store,
    clock,
    rateLimiter: new RateLimiter({ store, clock }),
    logger,
    sms,
    locateZip: locateZipFromTable,
    shelters,
    demo: true,
    config: blackoutConfig,
    ...over,
  };
  deps.store = store;
  deps.clock = clock;
  deps.sms = over.sms === undefined && 'sms' in over ? undefined : sms;
  deps.logger = logger;
  return { deps, store, clock, sms, logger };
}

import type { ChannelType } from '@ghostline/kit';
import type { BlackoutLineApp } from '../src/index.ts';

/** Sends one message through the app the way the kit does: classify, build the call, validate, execute. */
export async function say(
  app: BlackoutLineApp,
  text: string,
  channel: ChannelType = 'sms',
  phone = '+12025550123',
): Promise<string> {
  const intent = await app.llm.classifyIntent(text, app.intentNames);
  const call = app.buildToolCall(intent, { phoneNumber: phone, channel, conversationState: undefined });
  const tool = app.tools.find((t) => t.name === call.name);
  if (tool === undefined) throw new Error(`no tool ${call.name}`);
  const parsed = tool.inputSchema.parse(call.input);
  return (await tool.execute(parsed)) as string;
}
