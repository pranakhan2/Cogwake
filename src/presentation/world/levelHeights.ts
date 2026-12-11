// How the rules' height levels become heights in the 3D world. Every tile
// has a whole level (src/simulation/terrain); the world draws level × the
// height of one level (from game data), on top of a low base so that even
// level-0 shores and riverbanks stand dry above the sea at y = 0.

import { terrainHeightSettings } from '../../game-data/terrainHeights';

/** Height of level-0 land above the sea: a dry shore, low enough that bridges sit near the water. */
export const landBaseHeight = 0.12;

/** World units one level rises, exactly as the rules use. */
export const levelHeight = terrainHeightSettings.levelHeightWorldUnits;

/** The height of the ground graded flat at a level: where track, roads and buildings stand. */
export function heightOfLevel(level: number): number {
  return landBaseHeight + level * levelHeight;
}
