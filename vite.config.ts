import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

function copyPdfWorkerPlugin(): Plugin {
  return {
    name: 'copy-pdf-worker',
    closeBundle() {
      const candidates = [
        resolve(__dirname, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'),
        resolve(__dirname, 'node_modules/pdfjs-dist/build/pdf.worker.mjs'),
      ];
      const source = candidates.find((p) => existsSync(p));
      if (!source) {
        console.warn('[copy-pdf-worker] Could not find pdf.worker.min.mjs in node_modules');
        return;
      }
      const targetDir = resolve(__dirname, 'dist/assets');
      mkdirSync(targetDir, { recursive: true });
      copyFileSync(source, resolve(targetDir, 'pdf.worker.min.mjs'));
    },
  };
}

export default defineConfig({
  plugins: [react(), copyPdfWorkerPlugin()],
  base: './',
  build: {
    outDir: 'dist',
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
