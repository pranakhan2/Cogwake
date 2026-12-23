// Words for the build dock: its seven category buttons, the tray each opens,
// and the short lines and key figures on its item cards. The railway and
// road tools' own words are in transportToolText.ts.

import type { BuildingKind } from '../../game-data';
import type { BuildCategoryId } from '../build/buildCatalogue';

export interface BuildCategoryWords {
  /** On the button's label plate and the tray's heading. */
  readonly name: string;
  /** What the category holds, for screen readers and the button's tooltip. */
  readonly holds: string;
}

export const buildCategoryWords: Readonly<Record<BuildCategoryId, BuildCategoryWords>> = {
  rails: { name: 'Rails', holds: 'Track, stations and trains' },
  roads: { name: 'Roads', holds: 'Roads for carts and walkers' },
  harvest: { name: 'Harvest', holds: 'Lumber camps and farms: what grows' },
  mines: { name: 'Mines', holds: 'Quarries, pits and mines that dig' },
  works: { name: 'Works', holds: 'Furnaces and works that turn goods into goods' },
  town: { name: 'Town', holds: 'Homes, storehouses and the town clock' },
  sea: { name: 'Sea', holds: 'Harbours, fisheries, airship docks and the routes between them' },
};

/** One short line per building for its card; the inspection panel has the longer `buildingPurposes`. */
export const buildCardLines: Readonly<Record<BuildingKind, string>> = {
  depot: 'Stores goods; its carts fetch and deliver.',
  harbour: 'A shore storehouse where ships dock.',
  cottage: 'Beds for settlers near food and work.',
  lumberCamp: 'Fells trees. Goes beside forest.',
  quarry: 'Cuts stone. Goes beside rock.',
  farm: 'Grows grain. Goes on fertile soil.',
  fishery: 'Nets fish to eat. Goes on the shore.',
  ironMine: 'Digs ore. Goes on an ore deposit.',
  smelter: 'Smelts ore with wood into iron.',
  coalMine: 'Digs coal. Goes on a coal seam.',
  steelworks: 'Turns iron and coal into steel.',
  clayPit: 'Digs clay. Goes on a clay bed.',
  brickworks: 'Bakes clay with coal into bricks.',
  townhouse: 'Twice the beds of a cottage.',
  copperMine: 'Digs copper. Goes on a lode.',
  crystalMine: 'Digs aether. Goes on a vein.',
  brassworks: 'Melts copper with coal into brass.',
  clockTower: 'Homes in earshot work quicker.',
  aetherClock: 'A town clock that shines at all hours.',
  airshipDock: 'A high deck for airships. Needs no shore.',
};

export const buildDockText = {
  /** The collapsed dock's way back to looking around, while placing a building or charting a route. */
  done: 'Done',
  lastUsed: 'Last used',
  /** Read out on a category button that holds the goal card's next step. */
  holdsNextStep: 'holds the next step',
  /** The collapsed dock's chip, read out: it opens the tray again to switch to something else. */
  switchFrom: (itemName: string) => `${itemName}: choose something else`,
  /** "2 stone a batch": what one round of work makes. */
  perBatch: (outputs: string) => `${outputs} a batch`,
  /** "1 wood + 2 iron ore → 1 iron": what one round of work uses and makes. */
  turnsInto: (inputs: string, outputs: string) => `${inputs} → ${outputs}`,
  /** Joins goods in a recipe: "1 wood + 2 iron ore". */
  goodsJoiner: ' + ',
  workers: (count: number) => (count === 1 ? '1 worker' : `${count} workers`),
  /** On a landmark's card once the island has one. */
  oneIsEnough: 'This island has one already',
  /** On the aether clock's card where the plain clock stands: it is made of that one. */
  tapTheOneStanding: (name: string) => `Tap your ${name.toLowerCase()} to fit the lamp`,
  hurriesWork: (percent: number, hearingTiles: number) => `${percent}% quicker within ${hearingTiles} tiles`,
  houses: (count: number) => `Houses ${count} settlers`,
  /** On a route's card: how much its vessel takes at a time. */
  carries: (units: number) => `Carries ${units} at a time`,
  holdsEach: (count: number) => `Holds ${count} of each good`,
} as const;
