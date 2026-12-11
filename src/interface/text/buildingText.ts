// What each building is for, in one line, for the build menu and the
// inspection panel, and where it may stand, for the hint shown while placing
// it. Names come from game data (`displayName`); the game data has no
// player-facing purpose text, so it lives here.

import type { BuildingKind } from '../../game-data';

export const buildingPurposes: Readonly<Record<BuildingKind, string>> = {
  depot: 'The island’s strongroom. Whatever it holds pays for new buildings.',
  harbour: 'A storehouse on the shore where ships dock. Any island can pay for one.',
  station: 'Where trains stop. Picks up from and delivers to everything nearby.',
  cottage: 'Beds for 4 settlers, who come once there is food within a short walk and work to do.',
  lumberCamp: 'Fells trees for wood. Goes on or beside forest.',
  quarry: 'Cuts stone. Goes on or beside rock.',
  farm: 'Grows food to keep workers cheerful. Goes on fertile soil.',
  ironMine: 'Digs iron ore. Goes on an ore deposit.',
  smelter: 'Turns iron ore and wood into iron. Hot work.',
};

/** Where a building may stand, for the hint shown while placing it; `reachTiles` is a storehouse's reach. */
export const buildingPlacementHints: Readonly<Record<BuildingKind, (reachTiles: number) => string>> = {
  depot: () => 'Tap a highlighted tile on land.',
  harbour: () => 'Tap a highlighted shore tile beside open sea.',
  station: (reachTiles) => `Tap a highlighted tile. It serves everything within ${reachTiles} tiles.`,
  cottage: () => 'Tap a highlighted tile a short walk from work and food.',
  lumberCamp: (reachTiles) =>
    `Tap beside forest, within ${reachTiles} tiles of the depot, so its wood gets collected.`,
  quarry: (reachTiles) => `Tap beside rock, within ${reachTiles} tiles of a depot or station.`,
  farm: (reachTiles) => `Tap on fertile soil, within ${reachTiles} tiles of the depot.`,
  ironMine: (reachTiles) => `Tap an ore deposit, within ${reachTiles} tiles of a harbour or station.`,
  smelter: (reachTiles) => `Tap within ${reachTiles} tiles of the store that holds the ore and wood.`,
};
