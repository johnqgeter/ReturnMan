import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // Rapier's WebAssembly is inlined into the bundle, so the main chunk is large by design.
  build: { chunkSizeWarningLimit: 6000 },
  test: {
    include: ['test/**/*.test.ts'],
    // Timing noise must never fail the normal tests; `npm run test:perf` runs these.
    exclude: [...configDefaults.exclude, 'test/perf/**'],
    environment: 'node',
  },
});
