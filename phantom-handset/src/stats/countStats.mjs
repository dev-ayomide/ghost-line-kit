// Pure counting for the "How it was built" strip. No file access here: callers pass file contents.
// Plain ESM, so Node can run it from scripts/write-stats.mjs and the app can import it.

/** Replaces comments with spaces and the inside of string literals with nothing. */
export function stripCommentsAndStrings(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') i++;
    } else if (c === '/' && d === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
      out += ' ';
    } else if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      i++;
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\') i++;
        else if (src[i] === '\n' && quote !== '`') break;
        if (src[i] === '\n') out += '\n';
        i++;
      }
      i++;
      out += quote + quote;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const TEST_CALL = /(?<![\w.$])(?:it|test)(?:\.(?:only|each))?\(/g;

/** Number of `it(`, `test(`, `.only(` and `.each(` call sites in one test file. */
export function countTestCalls(source) {
  return (stripCommentsAndStrings(source).match(TEST_CALL) ?? []).length;
}

/** Number of `### Requirement N` headings outside code fences. */
export function countRequirements(markdown) {
  let inFence = false;
  let count = 0;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence && /^### Requirement \d+/.test(line)) count++;
  }
  return count;
}

/**
 * @param {{ specs: { name: string, requirements: string | undefined }[], testFiles: string[] }} input
 *   `requirements` is the content of requirements.md, or undefined when the folder has none.
 * @returns {{ specs: number, requirements: number, tests: number }}
 */
export function countStats(input) {
  const withReqs = input.specs.filter((s) => s.requirements !== undefined);
  return {
    specs: withReqs.length,
    requirements: withReqs.reduce((n, s) => n + countRequirements(s.requirements), 0),
    tests: input.testFiles.reduce((n, f) => n + countTestCalls(f), 0),
  };
}
