import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: { '@gv/core': resolve(__dirname, '../core/src/index.ts') },
  },
  test: {
    environment: 'jsdom',
  },
});
