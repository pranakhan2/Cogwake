// What each building is for, in one line, for the build menu and the
// inspection panel, and where it may stand, for the hint shown while placing
// it. Names come from game data (`displayName`); the game data has no
// player-facing purpose text, so it lives here.

import type { BuildingKind } from '../../game-data';

export const buildingPurposes: Readonly<Record<BuildingKind, string>> = {
  depot: 'The island’s strongroom. Whatever it holds pays for new buildings.',
  harbour: 'A storehouse on the shore where ships dock. Any island can pay for one.',
  cottage: 'Beds for 4 settlers, who come once there is food within a short walk and work to do.',
  lumberCamp: 'Fells trees for wood. Goes on or beside forest.',
  quarry: 'Cuts stone. Goes on or beside rock.',
  farm: 'Grows grain to keep workers fed and cheerful. Goes on fertile soil.',
  fishery: 'Hauls in fish, every bit as filling as grain. Goes on the shore, and wants open sea before it. A table with both draws settlers a little quicker.',
  ironMine: 'Digs iron ore. Goes on an ore deposit.',
  smelter: 'Turns iron ore and wood into iron. Hot work.',
  coalMine: 'Digs coal out of the dark seams. Goes on a coal seam.',
  steelworks: 'Blows iron and coal into steel, with sparks. Steel makes locomotives that pull longer trains.',
  clayPit: 'Scoops clay out of the wet beds. Goes on a clay bed.',
  brickworks: 'Bakes clay into bricks over a coal fire. Bricks turn cottages into townhouses.',
  townhouse: 'Beds for 8 settlers on a cottage’s plot. A cottage can be rebuilt as one from its panel, and nobody has to move out.',
  copperMine: 'Raises copper from under the red rock with a nodding beam engine. Goes on a copper lode.',
  crystalMine: 'Lifts aether crystal out of the high rock, a basket at a time. It must be asked nicely. Goes on an aether vein.',
  brassworks: 'Melts copper over coal into brass, for clocks and other things that must not be late.',
  clockTower: 'Tells the whole town the time. Everyone who lives within hearing works a little quicker. One to an island.',
  aetherClock: 'A town clock with an aether crystal for a lamp. It shines day and night, and homes a good way farther off keep time by it. One to an island.',
  airshipDock: 'A storehouse under a high deck where airships tie up. It needs no shore, only level ground and nerve. Any island can pay for one.',
};

/**
 * Where a building may stand, for the hint shown while placing it.
 * `cartRangeSeconds` is how far a hand cart goes one way.
 */
export const buildingPlacementHints: Readonly<Record<BuildingKind, (cartRangeSeconds: number) => string>> = {
  depot: () => 'Tap a highlighted tile on land. Its three carts serve what they reach.',
  harbour: () => 'Tap a highlighted shore tile beside open sea.',
  cottage: () => 'Tap a highlighted tile a short walk from work and food.',
  lumberCamp: (cartRangeSeconds) =>
    `Tap beside forest, within a ${cartRangeSeconds}-second cart trip of the depot or a station, so its wood gets fetched.`,
  quarry: (cartRangeSeconds) => `Tap beside rock, within a ${cartRangeSeconds}-second cart trip of a depot or station.`,
  farm: (cartRangeSeconds) => `Tap on fertile soil, within a ${cartRangeSeconds}-second cart trip of the depot.`,
  fishery: (cartRangeSeconds) =>
    `Tap a shore tile facing open sea, within a ${cartRangeSeconds}-second cart trip of a depot, harbour or station. A river holds few fish.`,
  ironMine: (cartRangeSeconds) => `Tap an ore deposit, within a ${cartRangeSeconds}-second cart trip of a harbour or station.`,
  smelter: (cartRangeSeconds) => `Tap within a ${cartRangeSeconds}-second cart trip of the store that holds the ore and wood.`,
  coalMine: (cartRangeSeconds) => `Tap a coal seam, within a ${cartRangeSeconds}-second cart trip of a harbour or station.`,
  steelworks: (cartRangeSeconds) => `Tap within a ${cartRangeSeconds}-second cart trip of the stores that hold the iron and coal.`,
  clayPit: (cartRangeSeconds) => `Tap a clay bed, within a ${cartRangeSeconds}-second cart trip of a harbour or station.`,
  brickworks: (cartRangeSeconds) => `Tap within a ${cartRangeSeconds}-second cart trip of the stores that hold the clay and coal.`,
  townhouse: () => 'Tap a highlighted tile a short walk from work and food, or tap a cottage to rebuild it instead.',
  copperMine: (cartRangeSeconds) => `Tap a green copper lode, within a ${cartRangeSeconds}-second cart trip of a harbour or station.`,
  crystalMine: (cartRangeSeconds) => `Tap a vein of pale crystal, within a ${cartRangeSeconds}-second cart trip of an airship dock.`,
  brassworks: (cartRangeSeconds) => `Tap within a ${cartRangeSeconds}-second cart trip of the stores that hold the copper and coal.`,
  clockTower: () => 'Tap a highlighted tile in the middle of town, where the most homes will hear it.',
  aetherClock: () => 'Tap a highlighted tile in the middle of town. If you have a clock tower already, tap that instead, and fit the lamp to it.',
  airshipDock: () => 'Tap a highlighted tile on open land. Its carts serve what they reach, like a harbour’s.',
};
