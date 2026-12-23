// Rebuilding a finished building in place as a better kind: a cottage as a
// townhouse. The player pays the difference between the two buildings' costs
// and the company's crew does the difference in work, so whoever lives there
// stays at home, fed and employed, the whole time. When the work is done the
// building changes kind and keeps its id, its residents and its stores.

import type { BuildingKind, GameData, ResourceAmounts } from '../../game-data';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import type { Building } from './buildingState';
import { companyCrewWorkPerSecond } from './constructionSystem';
import { shortfallBetween } from './resourceAmounts';

/** Absorbs floating-point error, as in constructionSystem. */
const completionTolerance = 1e-9;

/** The kind a building of this kind can be rebuilt as; null if there is none. */
export function rebuildKindFor(data: GameData, kind: BuildingKind): BuildingKind | null {
  return data.buildingKinds.find((candidate) => data.buildings[candidate].rebuiltFrom === kind) ?? null;
}

/** What the new kind costs beyond the building already standing. */
export function rebuildCost(data: GameData, fromKind: BuildingKind, toKind: BuildingKind): ResourceAmounts {
  return shortfallBetween(data.buildings[fromKind].constructionCost, data.buildings[toKind].constructionCost);
}

/** Starts the work on a building that has been paid for (see commands/rebuildBuilding). */
export function beginRebuilding(data: GameData, building: Building, toKind: BuildingKind): void {
  const workRequiredSeconds = data.buildings[toKind].constructionWorkSeconds - data.buildings[building.kind].constructionWorkSeconds;
  building.rebuild = { toKind, workDoneSeconds: 0, workRequiredSeconds };
}

export function isBeingRebuilt(building: Building): boolean {
  return building.rebuild !== undefined;
}

/** How much of the rebuilding is done, from 0 to 1; 0 when none is under way. */
export function rebuildProgress(building: Building): number {
  const rebuild = building.rebuild;
  return rebuild === undefined ? 0 : Math.min(1, rebuild.workDoneSeconds / rebuild.workRequiredSeconds);
}

/** The system: the company's crew works on every building being rebuilt. */
export function advanceRebuilding(state: GameState, data: GameData): void {
  for (const building of Object.values(state.buildings)) {
    const rebuild = building.rebuild;
    if (rebuild === undefined) {
      continue;
    }
    rebuild.workDoneSeconds += secondsPerTick(data) * companyCrewWorkPerSecond(state, data, building.islandId);
    if (rebuild.workDoneSeconds + completionTolerance >= rebuild.workRequiredSeconds) {
      completeRebuilding(state, building, rebuild.toKind);
    }
  }
}

function completeRebuilding(state: GameState, building: Building, toKind: BuildingKind): void {
  const { rebuild: _finished, ...standing } = building;
  state.buildings[building.id] = { ...standing, kind: toKind };
}
