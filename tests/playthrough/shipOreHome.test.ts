// Plays the whole vertical slice headlessly, as a scripted player who only
// submits commands and reads the game: the iron ore is shipped home and
// smelted beside the home harbour.

import { describe } from 'vitest';
import { itCompletesTheSliceOnEverySeed } from './sliceCompletion';
import { shipOreHomePlan } from './verticalSlicePlans';

describe('the vertical slice, shipping the ore home to smelt', () => {
  itCompletesTheSliceOnEverySeed(shipOreHomePlan);
});
