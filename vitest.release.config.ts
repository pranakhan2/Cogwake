// Vitest configuration for a full release: every test, including the long
// playthroughs, endurance runs and world seeds that the everyday set leaves out.
import { configDefaults, defineConfig } from 'vitest/config';
import { testTimeoutMilliseconds } from './vitest.config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: [...configDefaults.exclude],
    environment: 'node',
    testTimeout: testTimeoutMilliseconds,
    provide: { checksEverySeed: true },
  },
});
