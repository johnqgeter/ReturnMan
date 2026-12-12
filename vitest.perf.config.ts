import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/perf/**/*.test.ts'],
    environment: 'node',
    // The measured numbers are the point of these tests, so show their output even when they pass.
    silent: false,
    // One file at a time, so perf scenarios don't compete for the CPU they are timing.
    fileParallelism: false,
    testTimeout: 120_000,
  },
});
