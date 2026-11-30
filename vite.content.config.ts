import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { getOutDir, resolveTargetBrowser } from './build.target.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const targetBrowser = resolveTargetBrowser();
const outDir = getOutDir(targetBrowser);

export default defineConfig({
  define: {
    __TARGET_BROWSER__: JSON.stringify(targetBrowser),
  },
  build: {
    outDir,
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: resolve(__dirname, 'src/content/snipper.ts'),
      name: 'AssignableSnipper',
      formats: ['iife'],
      fileName: () => 'content/snipper.js',
    },
  },
});
