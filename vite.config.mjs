import { defineConfig } from 'vite';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  const isLocalhost = mode === 'development';
  // `vite build --mode octoprint` builds the app into the OctoPrint plugin's static folder
  const isOctoPrint = mode === 'octoprint';
  return {
    base: isOctoPrint ? './' : (isLocalhost ? '/' : '/sand-table-pattern-maker/'),
    root: 'src',
    publicDir: '../public',
    build: {
      outDir: isOctoPrint ? '../octoprint_sandtable/static/app' : '../dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'src/index.html'),
          env: resolve(__dirname, 'src/js/env.js'),
        },
      },
    },
    server: {
      open: true,
    },
    optimizeDeps: {
      include: ['@markroland/path-helper'],
    },
  };
});