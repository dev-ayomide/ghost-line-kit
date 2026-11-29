import type { z } from 'zod';
import { resolveErrorCopy, type ErrorCopy } from '../errors.js';
import { LIMITS } from '../limits.js';

/** A tool the agent may call. `execute` receives the validated, parsed input. */
export interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  execute: (input: unknown) => Promise<unknown>;
}

export type ToolResult =
  | { ok: true; output: unknown }
  | { ok: false; userMessage: string };

// Plain GSM-7 text only. Each is a single SMS and has a recovery action.
const UNKNOWN_TOOL_MESSAGE = 'That is not available. Try again or send HELP for options.';
const INVALID_INPUT_MESSAGE =
  'That did not work. Check your message and try again. Send HELP for options.';
const FAILED_MESSAGE = 'Something went wrong. Try again in a moment. Send HELP for options.';

function capped(message: string): string {
  return message.slice(0, LIMITS.reply.errorMaxLength);
}

export interface ToolRegistryOptions {
  /** Optional replacements for the registry's three messages (K2). Validated like a KitError text. */
  errorCopy?: Pick<ErrorCopy, 'unknownTool' | 'invalidInput' | 'toolFailed'>;
}
export class ToolRegistry {
  private readonly tools = new Map<string, Tool>();
  private readonly unknownToolMessage: string;
  private readonly invalidInputMessage: string;
  private readonly failedMessage: string;
  constructor(options: ToolRegistryOptions = {}) {
    const copy = resolveErrorCopy(options.errorCopy);
    this.unknownToolMessage = copy.unknownTool ?? UNKNOWN_TOOL_MESSAGE;
    this.invalidInputMessage = copy.invalidInput ?? INVALID_INPUT_MESSAGE;
    this.failedMessage = copy.toolFailed ?? FAILED_MESSAGE;
  }

  register(tool: Tool): void {
    if (typeof tool.name !== 'string' || tool.name.trim() === '') {
      throw new Error('Tool name must not be empty.');
    }
    if (this.tools.has(tool.name)) {
      throw new Error('Tool name is already registered.');
    }
    this.tools.set(tool.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  list(): Tool[] {
    return [...this.tools.values()];
  }

  async invoke(name: string, input: unknown): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) return { ok: false, userMessage: capped(this.unknownToolMessage) };

    let parsed: unknown;
    try {
      const result = tool.inputSchema.safeParse(input);
      if (!result.success) return { ok: false, userMessage: capped(this.invalidInputMessage) };
      parsed = result.data;
    } catch {
      return { ok: false, userMessage: capped(this.invalidInputMessage) };
    }

    try {
      const output = await tool.execute(parsed);
      return { ok: true, output };
    } catch {
      return { ok: false, userMessage: capped(this.failedMessage) };
    }
  }
}
