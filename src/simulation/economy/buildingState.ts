// GameState types for buildings: what they store, produce and who works or lives in them.

import type { BuildingKind, ResourceAmounts, ResourceKind } from '../../game-data';
import type { BuildingId, IslandId, WorkerId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';

/**
 * Why a producer is not making progress right now, for the inspection panel.
 * 'nothingLeftToHarvest': less than one batch is left on the land in its
 * working area (see naturalResources).
 */
export type ProductionStall = 'noWorkersOnSite' | 'missingInputs' | 'outputStorageFull' | 'nothingLeftToHarvest';

export interface ProductionState {
  /**
   * Work done on the current cycle, in full-speed seconds. The cycle completes
   * when this reaches the recipe's `cycleSeconds`. Each tick adds
   * tickSeconds × (filled posts ÷ worker posts) × the hunger factor.
   */
  progressSeconds: number;
  /** True once the current cycle's inputs have been taken out of storage. */
  inputsTakenForCurrentCycle: boolean;
  /** Total cycles finished since the building was placed. */
  completedCycles: number;
  /** Null while producing. */
  stall: ProductionStall | null;
}

/** Homes only: cottages and townhouses. */
export interface HousingState {
  residentWorkerIds: WorkerId[];
  /**
   * How much longer the food already eaten will last. When it reaches zero the
   * cottage eats from its pantry (its storage); if the pantry is empty the
   * residents go hungry until food arrives.
   */
  fedSecondsRemaining: number;
  /** Fed residents work at full speed; hungry ones at the hungry work-speed factor. */
  residentsAreFed: boolean;
  /** What the last meal was, so the next can be a change; missing until the first meal (and in saves from before there was a choice). */
  lastFoodEaten?: ResourceKind;
}

/**
 * A building still being raised. It provides nothing (no storage, carts,
 * housing, production or harbour) until the work is done.
 */
export interface ConstructionState {
  /** Building work done so far, in builder-seconds of full-speed work. */
  workDoneSeconds: number;
  /** Work needed to finish; the kind's `constructionWorkSeconds`. */
  workRequiredSeconds: number;
  /** Workers whose temporary workplace this site is, whether or not they are on site now. */
  builderWorkerIds: WorkerId[];
}

/**
 * A finished building being rebuilt in place as another kind. It goes on
 * being what it was, its residents at home and its stores in use, until the
 * work is done (see rebuilding).
 */
export interface RebuildState {
  readonly toKind: BuildingKind;
  workDoneSeconds: number;
  readonly workRequiredSeconds: number;
}

export interface Building {
  readonly id: BuildingId;
  readonly kind: BuildingKind;
  readonly tile: TileCoordinate;
  readonly islandId: IslandId;
  /**
   * Goods held here, normally at most the kind's `storageCapacityPerResource`
   * of each; only a refund that fits nowhere else can pile a storehouse above it.
   * Depot and harbour: the island store. Producer: inputs waiting and output
   * not yet collected by cart. Cottage: the pantry. (A station's platform is
   * its RailwayStation's storage.)
   */
  storage: ResourceAmounts;
  /** Workers whose workplace this is, whether or not they are on site now. */
  assignedWorkerIds: WorkerId[];
  /** Present on buildings whose kind has a production recipe; otherwise null. */
  production: ProductionState | null;
  /** Present on homes; otherwise null. */
  housing: HousingState | null;
  /** Null once the building is complete; while it is a construction site, the work still to do. */
  construction: ConstructionState | null;
  /** Present only while the building is being rebuilt as another kind. */
  rebuild?: RebuildState;
}
