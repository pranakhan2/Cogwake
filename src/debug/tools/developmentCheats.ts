// Testing shortcuts that change the world directly, bypassing the game's
// rules. They live here, in the debug mode, and never in the simulation: the
// game must not be able to do any of this. Each returns a plain description
// of what it did, which the debug mode notes as a debug modification.

import type { GameData, ResourceKind } from '../../game-data';
import type { Building, GameState, IslandId } from '../../simulation';
import {
  advanceWorks,
  groundHarvestedBy,
  completeConstruction,
  cottageForNextSettler,
  currentMilestone,
  isUnderConstruction,
  moveResidentsIn,
  workedTilesOf,
} from '../state/simulationQueries';
import { buildingLabel, buildingWithId, buildingsOf, islandNameOf, storageCapacityOf } from '../state/stateAccess';
import { stationLabel, stationWithId, worksOf } from '../state/transportAccess';

/** More rounds than any works has steps, so finishing them all cannot loop for ever if a step keeps failing. */
const mostWorksRounds = 10_000;

/** Adds goods to a storehouse or a station's platform, up to its capacity; returns what it did. */
export function debugAddResources(state: GameState, data: GameData, holderId: string, resource: ResourceKind, amount: number): string {
  const storehouse = buildingWithId(state, holderId);
  const station = stationWithId(state, holderId)?.station ?? null;
  const storage = storehouse?.storage ?? station?.storage ?? null;
  if (storage === null || !(amount > 0)) {
    return 'Nothing added: no such storehouse or station, or no amount.';
  }
  const capacity = storehouse === null ? data.railway.track.stationPlatformCapacityPerResource : storageCapacityOf(data, storehouse);
  const held = storage[resource] ?? 0;
  const added = Math.min(amount, Math.max(0, capacity - held));
  storage[resource] = held + added;
  const holder = storehouse === null ? stationLabel(holderId) : buildingLabel(storehouse);
  return `Added ${added} ${resource} to ${holder}${added < amount ? ' (capacity reached)' : ''}.`;
}

/**
 * Finishes every works at once, step by step through the works system's own
 * rules, as if the builders had done the work: each step is laid as it would
 * be, so a step the world no longer allows still cancels its works with a refund.
 */
export function debugFinishAllWorks(state: GameState, data: GameData): string {
  const started = worksOf(state).length;
  for (let round = 0; round < mostWorksRounds && worksOf(state).length > 0; round += 1) {
    for (const works of worksOf(state)) {
      works.workDoneOnStepSeconds = works.remainingSteps[0]?.workRequiredSeconds ?? 0;
    }
    advanceWorks(state, data);
  }
  return `Finished ${started} works${worksOf(state).length > 0 ? ` (${worksOf(state).length} could not be finished)` : ''}.`;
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
 * Sets every tile in a producer's working area to `percent` of full, as if
 * the land had been worked down (or had grown back) that far.
 */
export function debugSetLandStock(state: GameState, data: GameData, producerId: string, percent: number): string {
  const producer = buildingWithId(state, producerId);
  const ground = producer === null ? null : groundHarvestedBy(data, producer.kind);
  if (producer === null || ground === null || !Number.isFinite(percent)) {
    return 'Nothing changed: no such producer working the land, or no percentage.';
  }
  const share = Math.min(1, Math.max(0, percent / 100));
  const workedTiles = workedTilesOf(state, ground, producer);
  for (const { tileIndex } of workedTiles) {
    if (share >= 1) {
      delete state.naturalResources.amountByTileIndex[tileIndex];
    } else {
      state.naturalResources.amountByTileIndex[tileIndex] = share * ground.fullAmountPerTile;
    }
  }
  return `Set ${workedTiles.length} ${ground.terrain} tiles round ${buildingLabel(producer)} to ${Math.round(share * 100)}% full.`;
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
