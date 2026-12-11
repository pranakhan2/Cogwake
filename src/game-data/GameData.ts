// Bundles every definition and balance number into one object that the
// simulation systems receive, so tests can pass in altered data.

import { constructionSettings, type ConstructionSettings } from './construction';
import { settlementSettings, type SettlementSettings } from './settlement';
import { buildingDefinitions, buildingKinds, type BuildingDefinition, type BuildingKind } from './buildings';
import { islandDefinitions, type IslandDefinition, type IslandRole } from './islands';
import {
  initiallyUnlockedBuildings,
  milestoneDefinitions,
  type MilestoneDefinition,
} from './milestones';
import { resourceDefinitions, resourceKinds, type ResourceAmounts, type ResourceDefinition, type ResourceKind } from './resources';
import { simulationConstants, type SimulationConstants } from './simulationConstants';
import { homeDepotStartingStock } from './startingStock';
import { terrainDefinitions, type TerrainDefinition, type TerrainKind } from './terrain';
import { vehicleDefinitions, type VehicleDefinitions } from './vehicles';
import { workerSettings, type WorkerSettings } from './workers';
import { worldGenerationSettings, type WorldGenerationSettings } from './worldGeneration';

export interface GameData {
  readonly resources: Readonly<Record<ResourceKind, ResourceDefinition>>;
  readonly resourceKinds: readonly ResourceKind[];
  readonly terrain: Readonly<Record<TerrainKind, TerrainDefinition>>;
  readonly buildings: Readonly<Record<BuildingKind, BuildingDefinition>>;
  readonly buildingKinds: readonly BuildingKind[];
  readonly islands: Readonly<Record<IslandRole, IslandDefinition>>;
  readonly vehicles: VehicleDefinitions;
  readonly workers: WorkerSettings;
  readonly construction: ConstructionSettings;
  readonly settlement: SettlementSettings;
  /** In chain order; the first one not yet completed is the current milestone. */
  readonly milestones: readonly MilestoneDefinition[];
  readonly initiallyUnlockedBuildings: readonly BuildingKind[];
  readonly homeDepotStartingStock: ResourceAmounts;
  readonly simulation: SimulationConstants;
  readonly worldGeneration: WorldGenerationSettings;
}

export const gameData: GameData = {
  resources: resourceDefinitions,
  resourceKinds,
  terrain: terrainDefinitions,
  buildings: buildingDefinitions,
  buildingKinds,
  islands: islandDefinitions,
  vehicles: vehicleDefinitions,
  workers: workerSettings,
  construction: constructionSettings,
  settlement: settlementSettings,
  milestones: milestoneDefinitions,
  initiallyUnlockedBuildings,
  homeDepotStartingStock,
  simulation: simulationConstants,
  worldGeneration: worldGenerationSettings,
};
