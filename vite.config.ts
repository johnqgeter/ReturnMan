import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Rapier's WebAssembly is inlined into the bundle, so the main chunk is large by design.
  build: { chunkSizeWarningLimit: 6000 },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
