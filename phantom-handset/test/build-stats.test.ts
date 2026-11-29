import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The script is plain .mjs without types.
import { OUT_FILE, REPO_ROOT, collectStats, writeStats } from '../scripts/write-stats.mjs';

describe('build stats', () => {
  it('the generated JSON equals a fresh count of the repo', () => {
    // `pnpm test` writes the file first. Running vitest alone on a clean clone needs `pnpm --filter phantom-handset stats`.
    expect(existsSync(OUT_FILE), 'run: pnpm --filter phantom-handset stats').toBe(true);
    const saved = JSON.parse(readFileSync(OUT_FILE, 'utf8')) as Record<string, unknown>;
    const fresh = collectStats(REPO_ROOT) as Record<string, number>;
    expect({ specs: saved.specs, requirements: saved.requirements, tests: saved.tests }).toEqual(fresh);
    expect(fresh.specs).toBeGreaterThan(0);
  });

  it('fails with the name of an unreadable source and writes nothing', () => {
    const root = mkdtempSync(join(tmpdir(), 'stats-'));
    try {
      // A requirements.md that is a directory cannot be read as a file.
      mkdirSync(join(root, '.kiro', 'specs', 'broken', 'requirements.md'), { recursive: true });
      const out = join(root, 'out', 'build-stats.json');
      expect(() => writeStats(root, out)).toThrow(/requirements\.md/);
      expect(existsSync(out)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('counts a small fake repo', () => {
    const root = mkdtempSync(join(tmpdir(), 'stats-'));
    try {
      mkdirSync(join(root, '.kiro', 'specs', 'a'), { recursive: true });
      mkdirSync(join(root, '.kiro', 'specs', 'no-reqs'), { recursive: true });
      writeFileSync(join(root, '.kiro', 'specs', 'a', 'requirements.md'), '### Requirement 1: x\n### Requirement 2: y\n');
      mkdirSync(join(root, 'kit', 'test'), { recursive: true });
      writeFileSync(join(root, 'kit', 'test', 'a.test.ts'), "it('a', () => {});\ntest('b', () => {});\n");
      expect(collectStats(root)).toEqual({ specs: 1, requirements: 2, tests: 2 });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
