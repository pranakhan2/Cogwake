// Every building kind in the vertical slice: what it costs, where it may
// stand, and what it does once built. All buildings occupy exactly one tile.

import type { ResourceAmounts } from './resources';
import type { TerrainKind } from './terrain';

export type BuildingKind =
  | 'depot'
  | 'harbour'
  | 'station'
  | 'cottage'
  | 'lumberCamp'
  | 'quarry'
  | 'farm'
  | 'ironMine'
  | 'smelter';

/** One production cycle: consumes the inputs at the start, yields the outputs at the end. */
export interface ProductionRecipe {
  readonly inputs: ResourceAmounts;
  readonly outputs: ResourceAmounts;
  /** Length of a cycle with every worker post filled by a fed worker. */
  readonly cycleSeconds: number;
}

export interface HousingDefinition {
  /** Beds: how many settlers the finished cottage takes in (it starts empty; see settlement). */
  readonly residentCount: number;
  /** Food the whole cottage eats per minute; food is a pooled need per cottage. */
  readonly foodEatenPerMinute: number;
}

export interface BuildingDefinition {
  readonly kind: BuildingKind;
  readonly displayName: string;
  readonly constructionCost: ResourceAmounts;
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
  /** If true, one of the tile's four edge neighbours must be ocean (harbours). */
  readonly mustTouchOcean: boolean;
  /** Storehouses (depots, harbours) make up the island storage that pays for construction. */
  readonly isStorehouse: boolean;
  /** Number of workers the building employs when fully staffed. */
  readonly workerPosts: number;
  /** The most of each single resource the building can hold. */
  readonly storageCapacityPerResource: number;
  readonly production: ProductionRecipe | null;
  /**
   * Stations, depots and harbours serve every building within this many tiles
   * (Chebyshev distance): producer output inside is collected and consumers
   * inside are supplied. Null for buildings that serve nothing.
   */
  readonly catchmentRadiusTiles: number | null;
  readonly housing: HousingDefinition | null;
}

/** Land a general-purpose building can stand on. */
const ordinaryLand: readonly TerrainKind[] = ['grass', 'forest', 'rock', 'fertileSoil'];

const storehouseAndStationCatchmentRadiusTiles = 4;

export const buildingDefinitions: Readonly<Record<BuildingKind, BuildingDefinition>> = {
  depot: {
    kind: 'depot',
    displayName: 'Depot',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 120,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: true,
    workerPosts: 0,
    storageCapacityPerResource: 200,
    production: null,
    catchmentRadiusTiles: storehouseAndStationCatchmentRadiusTiles,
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
    catchmentRadiusTiles: storehouseAndStationCatchmentRadiusTiles,
    housing: null,
  },
  station: {
    kind: 'station',
    displayName: 'Station',
    constructionCost: { wood: 10, stone: 5 },
    constructionWorkSeconds: 45,
    allowedTerrain: ['grass', 'forest', 'rock', 'fertileSoil', 'ironOreDeposit', 'shore'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 0,
    // The platform: goods waiting for a train.
    storageCapacityPerResource: 30,
    production: null,
    catchmentRadiusTiles: storehouseAndStationCatchmentRadiusTiles,
    housing: null,
  },
  cottage: {
    kind: 'cottage',
    displayName: 'Cottage',
    constructionCost: { wood: 10 },
    constructionWorkSeconds: 60,
    allowedTerrain: ordinaryLand,
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 0,
    // The pantry: food delivered and waiting to be eaten.
    storageCapacityPerResource: 6,
    production: null,
    catchmentRadiusTiles: null,
    housing: { residentCount: 4, foodEatenPerMinute: 2 },
  },
  lumberCamp: {
    kind: 'lumberCamp',
    displayName: 'Lumber camp',
    constructionCost: { wood: 8 },
    constructionWorkSeconds: 60,
    allowedTerrain: ['grass', 'forest'],
    mustBeOnOrNextTo: 'forest',
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { wood: 2 }, cycleSeconds: 10 },
    catchmentRadiusTiles: null,
    housing: null,
  },
  quarry: {
    kind: 'quarry',
    displayName: 'Quarry',
    constructionCost: { wood: 12 },
    constructionWorkSeconds: 75,
    allowedTerrain: ['grass', 'rock'],
    mustBeOnOrNextTo: 'rock',
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { stone: 2 }, cycleSeconds: 15 },
    catchmentRadiusTiles: null,
    housing: null,
  },
  farm: {
    kind: 'farm',
    displayName: 'Farm',
    constructionCost: { wood: 10 },
    constructionWorkSeconds: 70,
    allowedTerrain: ['fertileSoil'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 2,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { food: 4 }, cycleSeconds: 20 },
    catchmentRadiusTiles: null,
    housing: null,
  },
  ironMine: {
    kind: 'ironMine',
    displayName: 'Iron mine',
    constructionCost: { wood: 20, stone: 10 },
    constructionWorkSeconds: 120,
    allowedTerrain: ['ironOreDeposit'],
    mustBeOnOrNextTo: null,
    mustTouchOcean: false,
    isStorehouse: false,
    workerPosts: 3,
    storageCapacityPerResource: 10,
    production: { inputs: {}, outputs: { ironOre: 3 }, cycleSeconds: 15 },
    catchmentRadiusTiles: null,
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
    production: { inputs: { ironOre: 2, wood: 1 }, outputs: { iron: 1 }, cycleSeconds: 12 },
    catchmentRadiusTiles: null,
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
  'station',
  'harbour',
  'ironMine',
  'smelter',
];
