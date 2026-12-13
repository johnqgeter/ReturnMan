import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // Rapier's WebAssembly is inlined into the bundle, so the main chunk is large by design.
  build: { chunkSizeWarningLimit: 6000 },
  test: {
    include: ['test/**/*.test.ts'],
    // Timing noise must never fail the normal tests; `npm run test:perf` runs these.
    exclude: [...configDefaults.exclude, 'test/perf/**'],
    // Some tests simulate many full Returns with real physics; on a slow or busy machine they can
    // exceed the 5 s default, so a timeout is a hang check here, not a speed check.
    testTimeout: 30_000,
    environment: 'node',
  },
});
