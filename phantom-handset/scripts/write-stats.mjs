// Writes src/generated/build-stats.json from the repo. Runs before `dev` and `build`.
// Reads files, then calls the pure counting in src/stats/countStats.mjs. Node built-ins only.
// If a source cannot be read it exits with an error that names it and writes nothing.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countStats } from '../src/stats/countStats.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(here, '..', '..');
export const OUT_FILE = resolve(here, '..', 'src', 'generated', 'build-stats.json');

function read(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    throw new Error(`build-stats: cannot read ${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function listDir(path) {
  try {
    return readdirSync(path);
  } catch (e) {
    throw new Error(`build-stats: cannot list ${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Same files as the `include` of the root vitest config: {kit,apps/*,phantom-handset}/{src,test}/**.test.ts(x). */
function findTestFiles(root) {
  const packages = ['kit', 'phantom-handset'];
  const appsDir = join(root, 'apps');
  if (existsSync(appsDir)) {
    for (const a of listDir(appsDir)) {
      if (statSync(join(appsDir, a)).isDirectory()) packages.push(join('apps', a));
    }
  }
  const out = [];
  const walk = (dir) => {
    for (const name of listDir(dir)) {
      if (name === 'node_modules' || name === 'dist' || name === 'dist-server') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.test\.(ts|tsx)$/.test(name)) out.push(full);
    }
  };
  for (const pkg of packages) {
    for (const sub of ['src', 'test']) {
      const dir = join(root, pkg, sub);
      if (existsSync(dir)) walk(dir);
    }
  }
  return out.sort();
}

/** Counts the repo at `root`. Throws an Error that names the source it could not read. */
export function collectStats(root = REPO_ROOT) {
  const specsDir = join(root, '.kiro', 'specs');
  const specs = listDir(specsDir)
    .filter((n) => statSync(join(specsDir, n)).isDirectory())
    .sort()
    .map((name) => {
      const file = join(specsDir, name, 'requirements.md');
      return { name, requirements: existsSync(file) ? read(file) : undefined };
    });
  const testFiles = findTestFiles(root).map((f) => read(f));
  return countStats({ specs, testFiles });
}

export function writeStats(root = REPO_ROOT, out = OUT_FILE) {
  const stats = collectStats(root);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ ...stats, generatedAt: new Date().toISOString() }, null, 2) + '\n');
  return stats;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const s = writeStats();
    console.log(`build-stats: ${s.specs} specs, ${s.requirements} requirements, ${s.tests} test cases -> ${relative(REPO_ROOT, OUT_FILE)}`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
