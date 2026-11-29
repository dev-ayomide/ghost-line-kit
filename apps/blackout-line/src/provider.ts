// An LlmProvider that never calls a model: the router decides. A model must not decide who
// gets a family message.
import type { Intent, LlmProvider } from '@ghostline/kit';
import { routeIntent } from './commands.ts';

export class BlackoutRuleProvider implements LlmProvider {
  async complete(_prompt: string): Promise<string> {
    return 'Rule-based line. No model is used.';
  }

  async classifyIntent(message: string, _intentNames: string[]): Promise<Intent> {
    return { name: routeIntent(message), parameters: {}, rawMessage: message };
  }
}
