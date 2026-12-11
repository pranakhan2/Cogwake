// The milestone chain of the vertical slice. One milestone is shown at a time,
// in this order; completing it unlocks the listed buildings.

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
 */
export type MilestoneCondition =
  /**
   * At least `amount` units of `resource` have been brought into storehouses
   * since the game began (the starting stock does not count).
   */
  | {
      readonly kind: 'resourceDeliveredToStorehouses';
      readonly resource: ResourceKind;
      readonly amount: number;
    }
  /** The combined storehouse contents of any one island reach `amount`. */
  | { readonly kind: 'resourceStoredOnOneIsland'; readonly resource: ResourceKind; readonly amount: number }
  /** At least `workerCount` workers live in cottages whose residents are fed. */
  | { readonly kind: 'workersHousedAndFed'; readonly workerCount: number }
  /** Trains have delivered at least `cargoUnits` units of goods, in total. */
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
  readonly title: string;
  readonly description: string;
  readonly condition: MilestoneCondition;
  readonly unlocksBuildings: readonly BuildingKind[];
}

/** Buildings the player may place before completing any milestone. */
export const initiallyUnlockedBuildings: readonly BuildingKind[] = [
  'depot',
  'cottage',
  'lumberCamp',
  'farm',
];

export const milestoneDefinitions: readonly MilestoneDefinition[] = [
  {
    id: 'firstTimber',
    title: 'First timber',
    description: 'Store 20 wood in the depot.',
    // Counts delivered wood, because the starting stock alone would complete it.
    condition: { kind: 'resourceDeliveredToStorehouses', resource: 'wood', amount: 20 },
    unlocksBuildings: ['quarry'],
  },
  {
    id: 'aRoofAndAMeal',
    title: 'A roof and a meal',
    description: 'House 12 workers and keep them fed.',
    // Three cottages: the two that staff the first lumber camp and farm are not enough on their own.
    condition: { kind: 'workersHousedAndFed', workerCount: 12 },
    unlocksBuildings: ['station'],
  },
  {
    id: 'ironHorse',
    title: 'Iron horse',
    description: 'Complete a train line carrying cargo.',
    condition: { kind: 'cargoDeliveredByTrain', cargoUnits: 1 },
    unlocksBuildings: ['harbour'],
  },
  {
    id: 'setSail',
    title: 'Set sail',
    description: 'Build a harbour and open a sea route to the iron island.',
    condition: { kind: 'seaRouteToIsland', island: 'iron' },
    unlocksBuildings: ['ironMine'],
  },
  {
    id: 'foothold',
    title: 'Foothold',
    description: 'Operate an iron mine on the iron island.',
    condition: { kind: 'buildingProducedOnIsland', building: 'ironMine', island: 'iron' },
    unlocksBuildings: ['smelter'],
  },
  {
    id: 'firstPour',
    title: 'First pour',
    description: 'Store 20 iron. Rumour has it the skies are next...',
    condition: { kind: 'resourceStoredOnOneIsland', resource: 'iron', amount: 20 },
    unlocksBuildings: [],
  },
];
