// Compares the gzip size of the built JS and CSS with bundle-budget.json.
// Usage: node scripts/check-budget.mjs [distDir]   (default: dist). Node built-ins only.
// The budget is the size measured before the handset-polish work, plus `marginPercent`.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));

/** Gzip bytes of all files with one extension in `<dist>/assets`. */
export function gzipBytes(distDir, ext) {
  const dir = join(distDir, 'assets');
  return readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0);
}

export function limitFor(baselineBytes, marginPercent) {
  return Math.ceil(baselineBytes * (1 + marginPercent / 100));
}

export function checkBudget(distDir, budget) {
  const rows = [
    { name: 'js', size: gzipBytes(distDir, '.js'), baseline: budget.baseline.jsGzipBytes },
    { name: 'css', size: gzipBytes(distDir, '.css'), baseline: budget.baseline.cssGzipBytes },
  ].map((r) => ({ ...r, limit: limitFor(r.baseline, budget.marginPercent) }));
  return { ok: rows.every((r) => r.size <= r.limit), rows };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] ?? join(here, '..', 'dist'));
  if (process.argv.includes('--measure')) {
    console.log(JSON.stringify({ jsGzipBytes: gzipBytes(dist, '.js'), cssGzipBytes: gzipBytes(dist, '.css') }));
  } else {
    const budget = JSON.parse(readFileSync(join(here, '..', 'bundle-budget.json'), 'utf8'));
    const { ok, rows } = checkBudget(dist, budget);
    for (const r of rows) console.log(`${r.name}: ${r.size} B gzip, limit ${r.limit} B (baseline ${r.baseline} B) ${r.size <= r.limit ? 'ok' : 'OVER'}`);
    process.exit(ok ? 0 : 1);
  }
}
