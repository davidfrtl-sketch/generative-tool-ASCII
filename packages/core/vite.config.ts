import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [dts({ include: ['src'], exclude: ['src/tests'] })],
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'GVCore',
      fileName: 'core',
      formats: ['es', 'umd'],
    },
  },
  test: {
    environment: 'node',
  },
});
