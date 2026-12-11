// Vitest configuration: unit tests for the simulation live under tests/.
import { defineConfig } from 'vitest/config';

/** Long randomised runs and whole playthroughs need far more than the default on slow build machines. */
const testTimeoutMilliseconds = 120_000;

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: testTimeoutMilliseconds,
  },
});
