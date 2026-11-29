#!/usr/bin/env node
// Used by the hooks "check-app-imports-on-save" and "check-app-imports-on-create".
//
// Rule (tech.md, structure.md): a file under apps/<app>/ may import only from
//   - '@ghostline/kit' (the public API, nothing deeper),
//   - 'zod',
//   - relative paths that stay inside the same app folder.
// Test files (apps/<app>/test/) may also import the test tools 'vitest' and 'fast-check'.
//
// Read-only: no network, writes nothing, deletes nothing. Exit 0 when every file passes, 1 when any
// import breaks the rule. The imports are read with the TypeScript parser, so comments, strings and
// multi-line imports are handled correctly.
//
// Usage:  node .kiro/hooks/check-app-imports.mjs            (checks apps/*/src and apps/*/test)
//         node .kiro/hooks/check-app-imports.mjs <file>...  (checks the given files)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SOURCE_EXT = /\.(ts|tsx|mts|js|mjs)$/;
const ALLOWED = new Set(['@ghostline/kit', 'zod']);
const ALLOWED_IN_TESTS = new Set(['vitest', 'fast-check']);

/** `apps/<app>/...` split into the app name and the folder inside it, or undefined. */
function locate(relPath) {
  const parts = relPath.split('/');
  if (parts[0] !== 'apps' || parts.length < 3) return undefined;
  return { app: parts[1], inside: parts[2] };
}

/**
 * Checks the text of one file. `relPath` is the path from the repo root with forward slashes.
 * Returns a list of { line, spec, reason }.
 */
export function checkSource(text, relPath) {
  const where = locate(relPath);
  if (where === undefined) return [];
  const isTest = where.inside === 'test';
  const appDir = `apps/${where.app}/`;
  const found = [];
  const { importedFiles } = ts.preProcessFile(text, true, true);
  for (const { fileName: spec, pos } of importedFiles) {
    const line = text.slice(0, pos).split('\n').length;
    if (spec.startsWith('.')) {
      const target = join(dirname(relPath), spec).split(sep).join('/');
      if (!`${target}/`.startsWith(appDir)) {
        found.push({ line, spec, reason: 'a relative path that leaves the app folder (reaches into kit internals or another package)' });
      }
    } else if (ALLOWED.has(spec) || (isTest && ALLOWED_IN_TESTS.has(spec))) {
      // allowed
    } else {
      found.push({ line, spec, reason: 'not @ghostline/kit, zod or a relative path inside the app' });
    }
  }
  return found;
}

function walk(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === 'dist') continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (SOURCE_EXT.test(e.name)) out.push(full);
  }
}

function defaultFiles() {
  const files = [];
  let apps = [];
  try {
    apps = readdirSync(join(ROOT, 'apps'), { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    return files;
  }
  for (const app of apps) {
    for (const inside of ['src', 'test']) walk(join(ROOT, 'apps', app.name, inside), files);
  }
  return files.sort();
}

function main() {
  const args = process.argv.slice(2);
  const files = args.length > 0 ? args.map((a) => resolve(a)) : defaultFiles();
  const failures = [];
  let checked = 0;
  for (const file of files) {
    const rel = relative(ROOT, file).split(sep).join('/');
    if (locate(rel) === undefined || !SOURCE_EXT.test(rel)) continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    checked += 1;
    for (const f of checkSource(text, rel)) failures.push({ rel, ...f });
  }
  if (failures.length === 0) {
    console.log(`OK: ${checked} files under apps/ import only from @ghostline/kit, zod and relative paths inside their own app.`);
    return 0;
  }
  console.error('FAIL: the app import rule is broken. Apps may import only from @ghostline/kit, zod and relative paths inside the app (tech.md).');
  for (const f of failures) console.error(`FAIL ${f.rel}:${f.line} imports '${f.spec}': ${f.reason}`);
  return 1;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
