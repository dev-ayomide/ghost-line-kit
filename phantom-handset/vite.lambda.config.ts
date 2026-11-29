// Bundles infra/lambda.ts into one file for AWS Lambda (Node 22). Deployment config owned by Claude Code.
// Run from phantom-handset:  pnpm exec vite build --config vite.lambda.config.ts
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = resolve(__dirname, '..');

export default defineConfig({
  root: __dirname,
  publicDir: false,
  build: {
    ssr: resolve(root, 'infra/lambda.ts'),
    outDir: resolve(root, 'infra/dist'),
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: { output: { format: 'esm', entryFileNames: 'index.mjs' } },
  },
  // Bundle everything, including the kit and the AWS SDK (kept inside the file so the
  // function does not depend on the runtime's SDK version).
  ssr: { noExternal: true, target: 'node' },
});
