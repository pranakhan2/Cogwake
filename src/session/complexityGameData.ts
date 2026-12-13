// Turns the designed game data into the game data for one complexity level
// (see src/game-data/complexity.ts): starting stores, costs, regrowth and
// goal amounts are scaled; everything else is shared untouched. A pure
// function of its inputs, so the same level always yields the same data, and
// Steady yields the designed data itself.

import { complexityAdjustments, type ComplexityAdjustments, type ComplexityLevel } from '../game-data/complexity';
import type { BuildingDefinition, BuildingKind, GameData, LoopRailwaySettings, MilestoneCondition, MilestoneDefinition, NaturalResourceSettings, ResourceAmounts, RoadSettings } from '../game-data';

export function gameDataAtComplexity(data: GameData, level: ComplexityLevel): GameData {
  const adjustments = complexityAdjustments[level];
  if (isDesignedBalance(adjustments)) {
    return data;
  }
  return {
    ...data,
    homeDepotStartingStock: scaledAmounts(data.homeDepotStartingStock, adjustments.startingStoresFactor),
    buildings: scaledBuildings(data.buildings, adjustments.buildingCostFactor),
    railway: scaledRailway(data.railway, adjustments),
    roads: scaledRoads(data.roads, adjustments.bridgeCostFactor),
    naturalResources: scaledRegrowth(data.naturalResources, adjustments.regrowthFactor),
    milestones: data.milestones.map((milestone) => scaledMilestone(milestone, adjustments.goalAmountFactor)),
  };
}

function isDesignedBalance(adjustments: ComplexityAdjustments): boolean {
  return Object.values(adjustments).every((factor) => factor === 1);
}

/** Rounded to whole units; a positive amount never rounds away to nothing. */
export function scaledAmount(amount: number, factor: number): number {
  if (amount <= 0) {
    return amount;
  }
  return Math.max(1, Math.round(amount * factor));
}

function scaledAmounts(amounts: ResourceAmounts, factor: number): ResourceAmounts {
  return Object.fromEntries(Object.entries(amounts).map(([resource, amount]) => [resource, scaledAmount(amount, factor)]));
}

function scaledBuildings(buildings: GameData['buildings'], factor: number): GameData['buildings'] {
  const scaled = Object.entries(buildings).map(([kind, definition]): [string, BuildingDefinition] => [
    kind,
    { ...definition, constructionCost: scaledAmounts(definition.constructionCost, factor) },
  ]);
  return Object.fromEntries(scaled) as Record<BuildingKind, BuildingDefinition>;
}

function scaledRailway(railway: LoopRailwaySettings, adjustments: ComplexityAdjustments): LoopRailwaySettings {
  const track = railway.track;
  return {
    ...railway,
    track: {
      ...track,
      trackCostPerTile: scaledAmounts(track.trackCostPerTile, adjustments.trackCostFactor),
      bridgeCostPerTile: scaledAmounts(track.bridgeCostPerTile, adjustments.bridgeCostFactor),
      // A station is a platform the builders put up, so it follows the buildings.
      stationCost: scaledAmounts(track.stationCost, adjustments.buildingCostFactor),
    },
  };
}

function scaledRoads(roads: RoadSettings, bridgeCostFactor: number): RoadSettings {
  return { ...roads, roadBridgeCostPerTile: scaledAmounts(roads.roadBridgeCostPerTile, bridgeCostFactor) };
}

function scaledRegrowth(settings: NaturalResourceSettings, factor: number): NaturalResourceSettings {
  return {
    ...settings,
    grounds: settings.grounds.map((ground) => ({ ...ground, regrowthSharePerMinute: ground.regrowthSharePerMinute * factor })),
  };
}

function scaledMilestone(milestone: MilestoneDefinition, factor: number): MilestoneDefinition {
  return { ...milestone, condition: scaledCondition(milestone.condition, factor) };
}

/**
 * Only counted amounts scale. A first line still needs two stations, and a
 * building that must stand or produce once is not a number to scale.
 */
function scaledCondition(condition: MilestoneCondition, factor: number): MilestoneCondition {
  switch (condition.kind) {
    case 'trainDeliveries':
    case 'deliveriesAroundLoop':
      return { ...condition, deliveries: scaledAmount(condition.deliveries, factor) };
    case 'trainCallsAroundLoop':
      return { ...condition, calls: scaledAmount(condition.calls, factor) };
    case 'goodsBroughtInByRoad':
    case 'goodsLandedOnIsland':
    case 'resourceStoredOnOneIsland':
      return { ...condition, amount: scaledAmount(condition.amount, factor) };
    case 'branchOrBridgeTrack':
      return { ...condition, tiles: scaledAmount(condition.tiles, factor) };
    case 'stationsOnRailway':
    case 'finishedBuildingOnIsland':
    case 'buildingProducedOnIsland':
      return condition;
  }
}
