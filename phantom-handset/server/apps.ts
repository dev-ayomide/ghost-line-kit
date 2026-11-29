import type {
  ChannelAdapter,
  Clock,
  ErrorCopy,
  LlmProvider,
  MessageProcessorConfig,
  ProcessorCopy,
  Store,
  Tool,
} from '@ghostline/kit';
import { createBlackoutLine } from '@ghostline/blackout-line';
import { createOjaGhost } from '@ghostline/oja-ghost';

/** What the server loads from each app (design Open question 4). */
export interface HandsetApp {
  id: string;
  name: string;
  tools: Tool[];
  intentNames: string[];
  copy?: Partial<ProcessorCopy>;
  buildToolCall?: MessageProcessorConfig['buildToolCall'];
  renderOutput?: MessageProcessorConfig['renderOutput'];
  eraseUserData?: (phoneNumber: string) => Promise<void>;
  /** Optional classifier. When set, wire.ts uses it instead of the handset-wide provider. */
  llm?: LlmProvider;
  /** Optional text appended to menu replies (kit `nextStep` option). */
  nextStep?: string;
  /** Optional replacements for the kit's own error texts (kit `errorCopy`, K2). */
  errorCopy?: ErrorCopy;
}

/**
 * The apps served by the handset. Both are the real apps. They must share the handler's store and
 * clock, so `isSubscribed` and `hasStopped` read the records the processor writes. Blackout Line
 * gets `sms` for family messages: the handset passes a recording adapter that sends nothing.
 * With no `fetchAlerts`, Blackout Line runs in demo mode: every alert is a labelled fictional fixture.
 */
export function getApps(shared: { store: Store; clock: Clock; sms: ChannelAdapter }): HandsetApp[] {
  return [
    createOjaGhost({ store: shared.store, clock: shared.clock }),
    createBlackoutLine({ store: shared.store, clock: shared.clock, sms: shared.sms }),
  ];
}
