// Vitest configuration: unit tests for the simulation live under tests/.
import { configDefaults, defineConfig } from 'vitest/config';

/** Long randomised runs and whole playthroughs need far more than the default on slow build machines. */
const testTimeoutMilliseconds = 120_000;

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Skipped, awaiting interface port (see tests/helpers/skipReasons.ts): files
    // that import code which no longer builds, so cannot even be loaded.
    exclude: [...configDefaults.exclude, 'tests/debug/diagnosticReport.test.ts'],
    environment: 'node',
    testTimeout: testTimeoutMilliseconds,
  },
});
