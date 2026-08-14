import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  server: { port: 5174 },
  resolve: {
    alias: { '@gv/core': resolve(__dirname, '../core/src/index.ts') },
  },
  build: {
    lib: {
      entry:    resolve(__dirname, 'src/index.ts'),
      name:     'AsciiPlayer',
      fileName: 'ascii-player',
      formats:  ['es', 'umd'],
    },
    rollupOptions: {
      external: [],
    },
  },
});
