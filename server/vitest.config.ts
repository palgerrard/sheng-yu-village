import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      // In tests, resolve @sheng-yu-village/shared to a combined barrel that
      // re-exports both types and constants (the package main only exports types).
      '@sheng-yu-village/shared': resolve(__dirname, '../shared/vitest-exports.ts'),
    },
  },
});
