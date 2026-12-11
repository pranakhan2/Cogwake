// Testing shortcuts that change the world directly, bypassing the game's
// rules. They live here, in the debug mode, and never in the simulation: the
// game must not be able to do any of this. Each returns a plain description
// of what it did, which the debug mode notes as a debug modification.

import type { GameData, ResourceKind } from '../../game-data';
import type { Building, GameState, IslandId } from '../../simulation';
import {
  completeConstruction,
  cottageForNextSettler,
  currentMilestone,
  isUnderConstruction,
  moveResidentsIn,
} from '../state/simulationQueries';
import { buildingLabel, buildingWithId, buildingsOf, islandNameOf, storageCapacityOf } from '../state/stateAccess';

/** Adds goods to a storehouse, up to its capacity; returns what it did. */
export function debugAddResourcesToStorehouse(
  state: GameState,
  data: GameData,
  storehouseId: string,
  resource: ResourceKind,
  amount: number,
): string {
  const storehouse = buildingWithId(state, storehouseId);
  if (storehouse === null || !(amount > 0)) {
    return 'Nothing added: no such storehouse, or no amount.';
  }
  const held = storehouse.storage[resource] ?? 0;
  const added = Math.min(amount, Math.max(0, storageCapacityOf(data, storehouse) - held));
  storehouse.storage[resource] = held + added;
  return `Added ${added} ${resource} to ${buildingLabel(storehouse)}${added < amount ? ' (capacity reached)' : ''}.`;
}

/** Finishes every construction site at once, as if its builders had done the work. */
export function debugCompleteAllConstruction(state: GameState, data: GameData): string {
  const sites = buildingsOf(state).filter((building) => isUnderConstruction(building));
  for (const site of sites) {
    completeConstruction(state, data, site);
  }
  return `Completed ${sites.length} construction site${sites.length === 1 ? '' : 's'}.`;
}

/**
 * Marks the current milestone complete, as the milestone system does when its
 * goal is met: the next milestone's counted goals start from now.
 */
export function debugCompleteCurrentMilestone(state: GameState, data: GameData): string {
  const milestone = currentMilestone(state, data);
  if (milestone === null) {
    return 'Nothing to complete: every milestone is done.';
  }
  state.progression.completedMilestoneIds.push(milestone.id);
  state.progression.countsWhenMilestoneBegan = structuredClone(state.statistics);
  return `Completed milestone "${milestone.id}".`;
}

/**
 * Moves settlers straight into cottages with spare beds on the island, the
 * nearest to the landing place first (as the settlement system would pick),
 * falling back to any finished cottage with a spare bed.
 */
export function debugAddSettlers(state: GameState, data: GameData, islandId: IslandId, count: number): string {
  let added = 0;
  for (let settler = 0; settler < count; settler += 1) {
    const cottage = cottageForNextSettler(state, data, islandId) ?? anyCottageWithSpareBed(state, data, islandId);
    if (cottage === null) {
      break;
    }
    moveResidentsIn(state, cottage, 1);
    added += 1;
  }
  const island = islandNameOf(state, islandId);
  return added === 0 ? `No settlers added on ${island}: no finished cottage has a spare bed.` : `Added ${added} settler${added === 1 ? '' : 's'} on ${island}.`;
}

function anyCottageWithSpareBed(state: GameState, data: GameData, islandId: IslandId): Building | null {
  return (
    buildingsOf(state).find((building) => {
      const beds = data.buildings[building.kind]?.housing?.residentCount ?? 0;
      const residents = building.housing?.residentWorkerIds.length ?? beds;
      return building.islandId === islandId && !isUnderConstruction(building) && residents < beds;
    }) ?? null
  );
}
