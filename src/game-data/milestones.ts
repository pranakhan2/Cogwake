// The milestone chain, told in chapters. One milestone is shown at a time,
// in this order; completing it unlocks the listed buildings. A milestone
// played on an island the world does not have (an older save's) is left out
// of that world's chain (see simulation/progression/chain).
//
// Chapter 1 teaches the railway one idea at a time (GAME_DESIGN.md section 9):
// draw the island's first loop of track and put two stations on it (the
// company sends the island's first train free with the loop, so no early
// goal asks the player to buy one), let the train run its rounds, lay a road
// that brings a building into cart reach, reach farther with a side loop or
// a bridge, then go overseas: a harbour, a sea route, the iron island and
// the first pour. Track, stations, trains and roads are never locked; the
// buildings below are. Chapter 2 goes back to sea: fish for the table, then
// the coal island, its first cargo home, and steel poured from iron and coal.
// Chapter 3 finds the clay shoals, brings the first clay home, fires it with
// coal into bricks and rebuilds cottages as a street of townhouses. Chapter 4
// opens on the copper island, with a harbour there and its first copper home,
// melts it with coal into brass, and closes with a brass clock over the town.
// Chapter 5 goes up: an airship dock at home, the first flight to the sky
// island, which no ship can reach, and its aether crystal brought home.

import type { BuildingKind } from './buildings';
import type { IslandRole } from './islands';
import type { ResourceKind } from './resources';

export type MilestoneId =
  | 'firstLine'
  | 'ironHorse'
  | 'roadInland'
  | 'reachFarther'
  | 'harbourBuilt'
  | 'setSail'
  | 'foothold'
  | 'firstPour'
  | 'castANet'
  | 'blackIsle'
  | 'coalHome'
  | 'firstSteel'
  | 'reedShoals'
  | 'clayHome'
  | 'firstBricks'
  | 'brickStreet'
  | 'greenIsle'
  | 'copperHome'
  | 'firstBrass'
  | 'townClock'
  | 'raiseTheDock'
  | 'firstFlight'
  | 'crystalHome';

/**
 * What must be true for a milestone to complete. Each condition has a
 * measurable amount so the interface can show a progress bar.
 *
 * Counted conditions count only what happens while the milestone is the
 * current one, so nothing done earlier completes a milestone the moment it
 * appears. Conditions that are not counted either cannot be met early (the
 * first line is the first goal, the harbour and the coal mine are locked
 * until the goal before), or are no loss if they are: a player who already
 * has a harbour on the coal island has found it.
 */
export type MilestoneCondition =
  /** The island's railway has at least `stations` finished stations on finished track. */
  | { readonly kind: 'stationsOnRailway'; readonly island: IslandRole; readonly stations: number }
  /** Trains set down at least `deliveries` units of goods plus passengers, counted. */
  | { readonly kind: 'trainDeliveries'; readonly deliveries: number }
  /** Carts bring in at least `amount` goods from producers that only a road puts in their reach, counted. */
  | { readonly kind: 'goodsBroughtInByRoad'; readonly amount: number }
  /** Trains set down `deliveries` goods plus passengers, counted. */
  | { readonly kind: 'deliveriesAroundLoop'; readonly deliveries: number }
  /** At least `tiles` tiles of side-loop or bridge track are finished, counted. */
  | { readonly kind: 'branchOrBridgeTrack'; readonly tiles: number }
  /** A finished building of `building` kind stands on `island`. */
  | { readonly kind: 'finishedBuildingOnIsland'; readonly building: BuildingKind; readonly island: IslandRole }
  /** At least `count` finished buildings of `building` kind stand on `island`. */
  | { readonly kind: 'finishedBuildingsOnIsland'; readonly building: BuildingKind; readonly island: IslandRole; readonly count: number }
  /** Ships or airships land at least `amount` goods at docks on `island`, counted. */
  | { readonly kind: 'goodsLandedOnIsland'; readonly island: IslandRole; readonly amount: number }
  /** A building of `building` kind on `island` has completed a production cycle. */
  | { readonly kind: 'buildingProducedOnIsland'; readonly building: BuildingKind; readonly island: IslandRole }
  /** Cottages eat at least `amount` units of `food`, counted. */
  | { readonly kind: 'foodEaten'; readonly food: ResourceKind; readonly amount: number }
  /** The storehouses of `island` hold `amount` of `resource` between them. */
  | { readonly kind: 'resourceStoredOnIsland'; readonly resource: ResourceKind; readonly island: IslandRole; readonly amount: number }
  /** The combined storehouse contents of any one island reach `amount`. */
  | { readonly kind: 'resourceStoredOnOneIsland'; readonly resource: ResourceKind; readonly amount: number };

export interface MilestoneDefinition {
  readonly id: MilestoneId;
  /** The chapter of the story it belongs to, counted from 1; the goal card numbers goals within it. */
  readonly chapter: number;
  /** An island this goal is played on that older saves may not have; their chain leaves the goal out. Null: every world can play it. */
  readonly needsIsland: IslandRole | null;
  /** Player-facing words (title and description) live in the interface's text catalogue. */
  readonly condition: MilestoneCondition;
  readonly unlocksBuildings: readonly BuildingKind[];
  /** A big moment the interface marks with a celebration rather than the usual banner. */
  readonly isCelebrated: boolean;
}

/**
 * Buildings the player may place before completing any milestone. The
 * quarry is open from the start because track and stations need stone.
 */
export const initiallyUnlockedBuildings: readonly BuildingKind[] = ['depot', 'cottage', 'lumberCamp', 'quarry', 'farm'];

export const milestoneDefinitions: readonly MilestoneDefinition[] = [
  {
    id: 'firstLine',
    chapter: 1,
    needsIsland: null,
    condition: { kind: 'stationsOnRailway', island: 'home', stations: 2 },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'ironHorse',
    chapter: 1,
    needsIsland: null,
    // The free train that comes with the first loop sets down goods or riders: trains run only
    // when there is something to carry, so the goal is what they do of their own accord. Two
    // wagon loads, or a load and some workers riding to work, so it stays short on a long loop.
    condition: { kind: 'deliveriesAroundLoop', deliveries: 20 },
    unlocksBuildings: [],
    isCelebrated: true,
  },
  {
    id: 'roadInland',
    chapter: 1,
    needsIsland: null,
    // Eight cart loads from a producer only a road brings within reach.
    condition: { kind: 'goodsBroughtInByRoad', amount: 40 },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'reachFarther',
    chapter: 1,
    needsIsland: null,
    condition: { kind: 'branchOrBridgeTrack', tiles: 3 },
    unlocksBuildings: ['harbour'],
    isCelebrated: false,
  },
  {
    id: 'harbourBuilt',
    chapter: 1,
    needsIsland: null,
    condition: { kind: 'finishedBuildingOnIsland', building: 'harbour', island: 'home' },
    // The first goal by the sea: with fish, an island without soil can feed itself.
    unlocksBuildings: ['fishery'],
    isCelebrated: false,
  },
  {
    id: 'setSail',
    chapter: 1,
    needsIsland: null,
    condition: { kind: 'goodsLandedOnIsland', island: 'iron', amount: 55 },
    unlocksBuildings: ['ironMine'],
    isCelebrated: false,
  },
  {
    id: 'foothold',
    chapter: 1,
    needsIsland: null,
    condition: { kind: 'buildingProducedOnIsland', building: 'ironMine', island: 'iron' },
    unlocksBuildings: ['smelter'],
    isCelebrated: false,
  },
  {
    id: 'firstPour',
    chapter: 1,
    needsIsland: null,
    condition: { kind: 'resourceStoredOnOneIsland', resource: 'iron', amount: 35 },
    unlocksBuildings: [],
    isCelebrated: true,
  },
  {
    id: 'castANet',
    chapter: 2,
    needsIsland: null,
    // A few minutes' meals for a town that eats from both its fields and the sea.
    condition: { kind: 'foodEaten', food: 'fish', amount: 8 },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'blackIsle',
    chapter: 2,
    needsIsland: 'coal',
    condition: { kind: 'finishedBuildingOnIsland', building: 'harbour', island: 'coal' },
    unlocksBuildings: ['coalMine'],
    isCelebrated: false,
  },
  {
    id: 'coalHome',
    chapter: 2,
    needsIsland: 'coal',
    condition: { kind: 'resourceStoredOnIsland', resource: 'coal', island: 'home', amount: 30 },
    unlocksBuildings: ['steelworks'],
    isCelebrated: false,
  },
  {
    id: 'firstSteel',
    chapter: 2,
    needsIsland: 'coal',
    // Enough for the first steel locomotive, with a little over.
    condition: { kind: 'resourceStoredOnIsland', resource: 'steel', island: 'home', amount: 12 },
    unlocksBuildings: [],
    isCelebrated: true,
  },
  {
    id: 'reedShoals',
    chapter: 3,
    needsIsland: 'clay',
    condition: { kind: 'finishedBuildingOnIsland', building: 'harbour', island: 'clay' },
    unlocksBuildings: ['clayPit'],
    isCelebrated: false,
  },
  {
    id: 'clayHome',
    chapter: 3,
    needsIsland: 'clay',
    condition: { kind: 'resourceStoredOnIsland', resource: 'clay', island: 'home', amount: 30 },
    unlocksBuildings: ['brickworks'],
    isCelebrated: false,
  },
  {
    id: 'firstBricks',
    chapter: 3,
    needsIsland: 'clay',
    // Enough to rebuild the three cottages the next goal asks for.
    condition: { kind: 'resourceStoredOnIsland', resource: 'bricks', island: 'home', amount: 24 },
    unlocksBuildings: ['townhouse'],
    isCelebrated: false,
  },
  {
    id: 'brickStreet',
    chapter: 3,
    needsIsland: 'clay',
    condition: { kind: 'finishedBuildingsOnIsland', building: 'townhouse', island: 'home', count: 3 },
    unlocksBuildings: [],
    isCelebrated: true,
  },
  {
    id: 'greenIsle',
    chapter: 4,
    needsIsland: 'copper',
    condition: { kind: 'finishedBuildingOnIsland', building: 'harbour', island: 'copper' },
    unlocksBuildings: ['copperMine'],
    isCelebrated: false,
  },
  {
    id: 'copperHome',
    chapter: 4,
    needsIsland: 'copper',
    condition: { kind: 'resourceStoredOnIsland', resource: 'copper', island: 'home', amount: 30 },
    unlocksBuildings: ['brassworks'],
    isCelebrated: false,
  },
  {
    id: 'firstBrass',
    chapter: 4,
    needsIsland: 'copper',
    // What the clock of the next goal takes.
    condition: { kind: 'resourceStoredOnIsland', resource: 'brass', island: 'home', amount: 12 },
    unlocksBuildings: ['clockTower'],
    isCelebrated: false,
  },
  {
    id: 'townClock',
    chapter: 4,
    needsIsland: 'copper',
    condition: { kind: 'finishedBuildingOnIsland', building: 'clockTower', island: 'home' },
    unlocksBuildings: ['airshipDock'],
    isCelebrated: true,
  },
  {
    id: 'raiseTheDock',
    chapter: 5,
    needsIsland: 'sky',
    condition: { kind: 'finishedBuildingOnIsland', building: 'airshipDock', island: 'home' },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'firstFlight',
    chapter: 5,
    needsIsland: 'sky',
    // Most of one hold set down: the dock up there stands, and an airship has called.
    condition: { kind: 'goodsLandedOnIsland', island: 'sky', amount: 20 },
    unlocksBuildings: ['crystalMine'],
    isCelebrated: true,
  },
  {
    id: 'crystalHome',
    chapter: 5,
    needsIsland: 'sky',
    condition: { kind: 'resourceStoredOnIsland', resource: 'aether', island: 'home', amount: 20 },
    unlocksBuildings: ['aetherClock'],
    isCelebrated: true,
  },
];
