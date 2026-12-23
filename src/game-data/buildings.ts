// Every building kind in the game: what it costs, where it may
// stand, and what it does once built. All buildings occupy exactly one tile.

import type { ResourceAmounts } from './resources';
import type { TerrainKind } from './terrain';
import type { VesselKind } from './vehicles';

export type BuildingKind =
  | 'depot'
  | 'harbour'
  | 'cottage'
  | 'lumberCamp'
  | 'quarry'
  | 'farm'
  | 'fishery'
  | 'ironMine'
  | 'smelter'
  | 'coalMine'
  | 'steelworks'
  | 'clayPit'
  | 'brickworks'
  | 'townhouse'
  | 'copperMine'
  | 'brassworks'
  | 'clockTower'
  | 'aetherClock'
  | 'airshipDock'
  | 'crystalMine';

/** One production cycle: consumes the inputs at the start, yields the outputs at the end. */
export interface ProductionRecipe {
  readonly inputs: ResourceAmounts;
  readonly outputs: ResourceAmounts;
  /** Length of a cycle with every worker post filled by a fed worker. */
  readonly cycleSeconds: number;
}

export interface HousingDefinition {
  /** Beds: how many settlers the finished home takes in (it starts empty; see settlement). */
  readonly residentCount: number;
  /** Food the whole cottage eats per minute; food is a pooled need per cottage. */
  readonly foodEatenPerMinute: number;
}

/**
 * A landmark serves the town by standing there: each island may have one of
 * its kind, or of the kind it can be rebuilt as. Those who live within hearing of its bell keep better time.
 */
export interface LandmarkDefinition {
  /** Straight across the ground, in tiles, from the landmark to a home. */
  readonly hearingTiles: number;
  /** How much quicker those who hear it work: 0.1 is a tenth. */
  readonly workHurry: number;
}

export interface BuildingDefinition {
  readonly kind: BuildingKind;
  readonly displayName: string;
  readonly constructionCost: ResourceAmounts;
  /**
   * If set, a finished building of this kind can be rebuilt in place as this
   * one, for the difference in cost and work between the two (see
   * economy/rebuilding). Those who live there stay throughout.
   */
  readonly rebuiltFrom?: BuildingKind;
  /**
   * Building work needed to finish a construction site, in builder-seconds:
   * one fed builder on site does one second of it each second. Bigger
   * buildings take longer. See construction.ts for who does the work.
   */
  readonly constructionWorkSeconds: number;
  /** Terrain the building's own tile may have. */
  readonly allowedTerrain: readonly TerrainKind[];
  /**
   * If set, the building's tile or one of its eight neighbours must have this
   * terrain ("on or next to forest").
   */
  readonly mustBeOnOrNextTo: TerrainKind | null;
  /** If true, one of the tile's four edge neighbours must be ocean (harbours, fisheries). */
  readonly mustTouchOcean: boolean;
  /**
   * Storehouses (depots, harbours, airship docks) make up the island storage that pays for
   * construction, and keep hand carts that fetch and deliver goods (see roads).
   */
  readonly isStorehouse: boolean;
  /** Number of workers the building employs when fully staffed. */
  readonly workerPosts: number;
  /** The most of each single resource the building can hold. */
  readonly storageCapacityPerResource: number;
  readonly production: ProductionRecipe | null;
  readonly housing: HousingDefinition | null;
  readonly landmark?: LandmarkDefinition;
  /**
   * If set, vessels of this kind dock here, and routes join it to other
   * buildings that berth the same kind. Its materials come with the vessels,
   * so any island may pay for it (see constructionPayment).
   */
  readonly berths?: VesselKind;
}

/** Land a general-purpose building can stand on. */
const ordinaryLand: readonly TerrainKind[] = ['grass', 'forest', 'rock', 'fertileSoil'];

export const buildingDefinitions: Readonly<Record<BuildingKind, BuildingDefinition>> = {
  depot: {
    kind: 'depot',
    displayName: 'Depot',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 110,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: true,
    workerPosts: 0,
    storageCapacityPerResource: 200,
    production: null,
    housing: null,
  },
  harbour: {
    kind: 'harbour',
    displayName: 'Harbour',
    constructionCost: { wood: 30, stone: 15 },
    constructionWorkSeconds: 120,
    allowedTerrain: ['shore'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: true,
    isStorehouse: true,
    workerPosts: 0,
    storageCapacityPerResource: 200,
    production: null,
    housing: null,
    berths: 'steamship',
  },
  cottage: {
    kind: 'cottage',
    displayName: 'Cottage',
    constructionCost: { wood: 10 },
    constructionWorkSeconds: 80,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 0,
    // The pantry: food delivered and waiting to be eaten.
    storageCapacityPerResource: 6,
    production: null,
    housing: { residentCount: 4, foodEatenPerMinute: 2 },
  },
  lumberCamp: {
    kind: 'lumberCamp',
    displayName: 'Lumber camp',
    constructionCost: { wood: 8 },
    constructionWorkSeconds: 80,
    allowedTerrain: ['grass', 'forest'],
    mustBeOnOrNextTo: 'forest',
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { wood: 2 }, cycleSeconds: 10 },
    housing: null,
  },
  quarry: {
    kind: 'quarry',
    displayName: 'Quarry',
    constructionCost: { wood: 12 },
    constructionWorkSeconds: 95,
    allowedTerrain: ['grass', 'rock'],
    mustBeOnOrNextTo: 'rock',
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { stone: 2 }, cycleSeconds: 15 },
    housing: null,
  },
  farm: {
    kind: 'farm',
    displayName: 'Farm',
    constructionCost: { wood: 10 },
    constructionWorkSeconds: 90,
    allowedTerrain: ['fertileSoil'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { food: 6 }, cycleSeconds: 20 },
    housing: null,
  },
  // Food from a shore without soil: a little slower than a farm, so fields stay worth ploughing.
  fishery: {
    kind: 'fishery',
    displayName: 'Fishery',
    constructionCost: { wood: 14, stone: 4 },
    constructionWorkSeconds: 90,
    allowedTerrain: ['shore'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: true,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { fish: 5 }, cycleSeconds: 20 },
    housing: null,
  },
  ironMine: {
    kind: 'ironMine',
    displayName: 'Iron mine',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 75,
    allowedTerrain: ['ironOreDeposit'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { ironOre: 3 }, cycleSeconds: 14 },
    housing: null,
  },
  smelter: {
    kind: 'smelter',
    displayName: 'Smelter',
    constructionCost: { wood: 20, stone: 20 },
    constructionWorkSeconds: 120,
    allowedTerrain: ['grass', 'rock'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: { ironOre: 2, wood: 1 }, outputs: { iron: 1 }, cycleSeconds: 6 },
    housing: null,
  },
  coalMine: {
    kind: 'coalMine',
    displayName: 'Coal mine',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 75,
    allowedTerrain: ['coalSeam'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { coal: 3 }, cycleSeconds: 14 },
    housing: null,
  },
  steelworks: {
    kind: 'steelworks',
    displayName: 'Steelworks',
    constructionCost: { wood: 25, stone: 30 },
    constructionWorkSeconds: 140,
    allowedTerrain: ['grass', 'rock'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: { iron: 2, coal: 1 }, outputs: { steel: 1 }, cycleSeconds: 9 },
    housing: null,
  },
  clayPit: {
    kind: 'clayPit',
    displayName: 'Clay pit',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 75,
    allowedTerrain: ['clayBed'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { clay: 3 }, cycleSeconds: 14 },
    housing: null,
  },
  brickworks: {
    kind: 'brickworks',
    displayName: 'Brickworks',
    constructionCost: { wood: 20, stone: 25 },
    constructionWorkSeconds: 120,
    allowedTerrain: ['grass', 'rock'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: { clay: 2, coal: 1 }, outputs: { bricks: 2 }, cycleSeconds: 10 },
    housing: null,
  },
  // Twice a cottage's beds on the same plot. Its cost includes the cottage's wood, so demolishing it gives both back.
  townhouse: {
    kind: 'townhouse',
    displayName: 'Townhouse',
    constructionCost: { wood: 10, bricks: 8 },
    rebuiltFrom: 'cottage',
    constructionWorkSeconds: 140,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 0,
    storageCapacityPerResource: 12,
    production: null,
    housing: { residentCount: 8, foodEatenPerMinute: 4 },
  },
  copperMine: {
    kind: 'copperMine',
    displayName: 'Copper mine',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 75,
    allowedTerrain: ['copperLode'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { copper: 3 }, cycleSeconds: 14 },
    housing: null,
  },
  brassworks: {
    kind: 'brassworks',
    displayName: 'Brassworks',
    constructionCost: { wood: 25, stone: 30 },
    constructionWorkSeconds: 140,
    allowedTerrain: ['grass', 'rock'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: { copper: 2, coal: 1 }, outputs: { brass: 1 }, cycleSeconds: 9 },
    housing: null,
  },
  clockTower: {
    kind: 'clockTower',
    displayName: 'Clock tower',
    constructionCost: { bricks: 16, brass: 12 },
    constructionWorkSeconds: 120,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 0,
    storageCapacityPerResource: 0,
    production: null,
    housing: null,
    landmark: { hearingTiles: 10, workHurry: 0.1 },
  },
  // The town clock with an aether lamp in its belfry: seen shining from farther off than any bell is heard.
  aetherClock: {
    kind: 'aetherClock',
    displayName: 'Aether clock tower',
    constructionCost: { bricks: 16, brass: 12, aether: 10 },
    rebuiltFrom: 'clockTower',
    constructionWorkSeconds: 170,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 0,
    storageCapacityPerResource: 0,
    production: null,
    housing: null,
    landmark: { hearingTiles: 16, workHurry: 0.1 },
  },
  // A harbour for the air: it needs no shore, but its deck is dear and its sheds are small.
  airshipDock: {
    kind: 'airshipDock',
    displayName: 'Airship dock',
    constructionCost: { steel: 10, bricks: 20, brass: 10 },
    constructionWorkSeconds: 150,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: true,
    workerPosts: 0,
    storageCapacityPerResource: 100,
    production: null,
    housing: null,
    berths: 'airship',
  },
  // Crystal is slow to win and dear: a small basket at a time.
  crystalMine: {
    kind: 'crystalMine',
    displayName: 'Crystal mine',
    constructionCost: { wood: 20, stone: 15 },
    constructionWorkSeconds: 90,
    allowedTerrain: ['aetherVein'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { aether: 2 }, cycleSeconds: 14 },
    housing: null,
  },
};

/** Every building kind, in the order the build menu should list them. */
export const buildingKinds: readonly BuildingKind[] = [
  'depot',
  'cottage',
  'lumberCamp',
  'quarry',
  'farm',
  'harbour',
  'fishery',
  'ironMine',
  'smelter',
  'coalMine',
  'steelworks',
  'clayPit',
  'brickworks',
  'townhouse',
  'copperMine',
  'brassworks',
  'clockTower',
  'aetherClock',
  'airshipDock',
  'crystalMine',
];
