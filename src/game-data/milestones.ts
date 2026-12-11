// The milestone chain of the vertical slice. One milestone is shown at a time,
// in this order; completing it unlocks the listed buildings.
//
// The chain teaches the game in the order it is played: produce something,
// house and feed the workers who make it, connect places by rail, then
// expand across the sea to iron. The railway is never locked: stations are
// available from the first moment, because laying track is the heart of a
// transport game and the usual cure for a producer the depot cannot reach.

import type { BuildingKind } from './buildings';
import type { IslandRole } from './islands';
import type { ResourceKind } from './resources';

export type MilestoneId =
  | 'firstTimber'
  | 'aRoofAndAMeal'
  | 'ironHorse'
  | 'setSail'
  | 'foothold'
  | 'firstPour';

/**
 * What must be true for a milestone to complete. Each condition has a
 * measurable amount so the interface can show a progress indicator.
 *
 * Counted conditions (goods delivered, cargo carried) count only what
 * happens while the milestone is the current one, so nothing done earlier
 * completes a milestone the moment it appears.
 */
export type MilestoneCondition =
  /** At least `amount` units of `resource` brought into storehouses while this milestone is current. */
  | {
      readonly kind: 'resourceDeliveredToStorehouses';
      readonly resource: ResourceKind;
      readonly amount: number;
    }
  /** The combined storehouse contents of any one island reach `amount`. */
  | { readonly kind: 'resourceStoredOnOneIsland'; readonly resource: ResourceKind; readonly amount: number }
  /** Cottages eat at least `meals` units of food while this milestone is current. */
  | { readonly kind: 'mealsEatenInCottages'; readonly meals: number }
  /** Trains deliver at least `cargoUnits` units of goods while this milestone is current. */
  | { readonly kind: 'cargoDeliveredByTrain'; readonly cargoUnits: number }
  /** A sea route links a harbour on the home island with one on `island`. */
  | { readonly kind: 'seaRouteToIsland'; readonly island: IslandRole }
  /** A building of `building` kind on `island` has completed a production cycle. */
  | {
      readonly kind: 'buildingProducedOnIsland';
      readonly building: BuildingKind;
      readonly island: IslandRole;
    };

export interface MilestoneDefinition {
  readonly id: MilestoneId;
  /** Player-facing words (title and description) live in the interface's text catalogue. */
  readonly condition: MilestoneCondition;
  readonly unlocksBuildings: readonly BuildingKind[];
}

/** Buildings the player may place before completing any milestone. */
export const initiallyUnlockedBuildings: readonly BuildingKind[] = [
  'depot',
  'cottage',
  'lumberCamp',
  'farm',
  'station',
];

export const milestoneDefinitions: readonly MilestoneDefinition[] = [
  {
    id: 'firstTimber',
    // Counts delivered wood, because the starting stock alone would complete it.
    condition: { kind: 'resourceDeliveredToStorehouses', resource: 'wood', amount: 20 },
    unlocksBuildings: ['quarry'],
  },
  {
    id: 'aRoofAndAMeal',
    // Counted in meals, so it always takes a few minutes of a farm feeding cottages, and every
    // cottage housed and fed brings it closer: three cottages manage it in about four minutes.
    condition: { kind: 'mealsEatenInCottages', meals: 24 },
    unlocksBuildings: [],
  },
  {
    id: 'ironHorse',
    // Enough cargo that the first line runs for a few minutes of round trips, not just exists.
    condition: { kind: 'cargoDeliveredByTrain', cargoUnits: 20 },
    unlocksBuildings: ['harbour'],
  },
  {
    id: 'setSail',
    condition: { kind: 'seaRouteToIsland', island: 'iron' },
    unlocksBuildings: ['ironMine'],
  },
  {
    id: 'foothold',
    condition: { kind: 'buildingProducedOnIsland', building: 'ironMine', island: 'iron' },
    unlocksBuildings: ['smelter'],
  },
  {
    id: 'firstPour',
    condition: { kind: 'resourceStoredOnOneIsland', resource: 'iron', amount: 15 },
    unlocksBuildings: [],
  },
];
