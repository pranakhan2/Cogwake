// What each building is for, in one line, for the build menu and the
// inspection panel. Names come from game data (`displayName`); the game data
// has no player-facing purpose text, so it lives here.

import type { BuildingKind } from '../../game-data';

export const buildingPurposes: Readonly<Record<BuildingKind, string>> = {
  depot: 'Stores goods. What the island stores pays for new buildings.',
  harbour: 'A storehouse on the shore where ships dock. Can be paid for from any island.',
  station: 'A train stop. Serves the buildings around it.',
  cottage: 'Home for 4 workers. Needs food from a nearby store.',
  lumberCamp: 'Fells trees for wood. Build on or next to forest.',
  quarry: 'Cuts stone. Build on or next to rock.',
  farm: 'Grows food for your workers. Build on fertile soil.',
  ironMine: 'Digs iron ore. Build on an ore deposit.',
  smelter: 'Turns iron ore and wood into iron.',
};

/** Where a building may stand, for the hint shown while placing it. */
export const buildingPlacementHints: Readonly<Record<BuildingKind, string>> = {
  depot: 'Tap a highlighted tile on land.',
  harbour: 'Tap a highlighted shore tile beside open sea.',
  station: 'Tap a highlighted tile near the buildings it should serve.',
  cottage: 'Tap a highlighted tile within walking distance of work.',
  lumberCamp: 'Tap a highlighted tile on or next to forest.',
  quarry: 'Tap a highlighted tile on or next to rock.',
  farm: 'Tap a highlighted tile of fertile soil.',
  ironMine: 'Tap a highlighted ore deposit.',
  smelter: 'Tap a highlighted tile on grass or rock.',
};
