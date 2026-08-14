import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig(({ command }) => ({
  base:   command === 'build' ? './' : '/',
  server: { port: 5173, strictPort: true },
  resolve: {
    // __dirname is injected by Vite for ESM config files
    alias: { '@gv/core': resolve(__dirname, '../core/src/index.ts') },
  },
}));
