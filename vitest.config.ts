// Vitest configuration: unit tests for the simulation live under tests/.
//
// There are two sets of tests:
//   - the everyday set (`npm test`), which finishes in about two minutes and
//     checks generated worlds on a small sample of seeds, and
//   - the full release set (`npm run test:release`), which adds the long
//     playthroughs and endurance runs below and checks every seed (see
//     tests/helpers/generatedWorlds.ts). Run it before a full release.
import { configDefaults, defineConfig } from 'vitest/config';

/** Long randomised runs and whole playthroughs need far more than the default on slow build machines. */
export const testTimeoutMilliseconds = 120_000;

/** Whole playthroughs and endurance runs: most of the suite's running time, kept for full releases. */
const longRunningTests = [
  'tests/guidance/followingTheGoalCard.test.ts',
  'tests/guidance/followingChapterTwo.test.ts',
  'tests/guidance/followingChapterThree.test.ts',
  'tests/guidance/followingChapterFour.test.ts',
  'tests/guidance/followingChapterFive.test.ts',
  'tests/guidance/farClayDiggings.test.ts',
  'tests/playthrough/playthroughDeterminism.test.ts',
  'tests/roads/cartSafety.test.ts',
  'tests/loopRailway/noGridlock.test.ts',
  'tests/loopRailway/largeIsland.test.ts',
];

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: [...configDefaults.exclude, ...longRunningTests],
    environment: 'node',
    testTimeout: testTimeoutMilliseconds,
    provide: { checksEverySeed: false },
  },
});
