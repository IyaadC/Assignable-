import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { createManifest, getOutDir, resolveTargetBrowser } from './build.target.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const targetBrowser = resolveTargetBrowser();
const outDir = getOutDir(targetBrowser);

function extensionAssetsPlugin(): Plugin {
  return {
    name: 'assignable-extension-assets',
    closeBundle() {
      const targetOutDir = resolve(__dirname, outDir);

      // 1. Write browser-specific Manifest V3 manifest.json
      const manifest = createManifest(targetBrowser);
      mkdirSync(targetOutDir, { recursive: true });
      writeFileSync(
        resolve(targetOutDir, 'manifest.json'),
        `${JSON.stringify(manifest, null, 2)}\n`,
        'utf-8',
      );

      // 2. Copy local pdf.worker.min.mjs for strict MV3 CSP compliance
      const workerCandidates = [
        resolve(__dirname, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'),
        resolve(__dirname, 'node_modules/pdfjs-dist/build/pdf.worker.mjs'),
      ];
      const workerSource = workerCandidates.find((p) => existsSync(p));
      if (!workerSource) {
        console.warn('[extensionAssetsPlugin] Could not find pdf.worker.min.mjs in node_modules');
        return;
      }
      const assetsDir = resolve(targetOutDir, 'assets');
      mkdirSync(assetsDir, { recursive: true });
      copyFileSync(workerSource, resolve(assetsDir, 'pdf.worker.min.mjs'));
    },
  };
}

export default defineConfig({
  plugins: [react(), extensionAssetsPlugin()],
  base: './',
  define: {
    __TARGET_BROWSER__: JSON.stringify(targetBrowser),
  },
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'popup.html'),
        sidepanel: resolve(__dirname, 'sidepanel.html'),
        background: resolve(__dirname, 'src/background/index.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background') {
            return 'background.js';
          }
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
});
