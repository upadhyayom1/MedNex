import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.js'],
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 15000,
  },
});
