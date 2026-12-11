// Plays the whole vertical slice headlessly, as a scripted player who only
// submits commands and reads the game: the ore is collected and smelted on
// the iron island, with a railway there carrying what the ship brings.

import { describe } from 'vitest';
import { itCompletesTheSliceOnEverySeed } from './sliceCompletion';
import { smeltOnIronIslandPlan } from './verticalSlicePlans';

describe('the vertical slice, smelting on the iron island', () => {
  itCompletesTheSliceOnEverySeed(smeltOnIronIslandPlan);
});
