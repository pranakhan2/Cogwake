// Works system: raises every works a little each tick, step by step, and puts
// each finished step into the world at once, so trains and carts use a
// stretch only when it is built.
//
// Each tick the step under way gains, in work-seconds, the island's company
// crew's work (as on a construction site; see economy/constructionSystem)
// plus that of each builder on the works, at their work speed, counting at
// most mostBuildersPerSite builders. When the step's work is done it is laid
// through the railway's or roads' own rules (layTrack, layRoad, placeStation),
// which check it again against the world as it is now. A step that can no
// longer be laid (track it joined was removed meanwhile, say) cancels the
// works, refunding every step not yet built. Finished works let their crew go.
//
// Works queued behind others (drawn on from them before they were finished)
// make no progress until those are finished, and are cancelled with them.

import type { GameData } from '../../game-data';
import { constructionWorkRateFor } from '../economy/constructionSystem';
import { storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import { issueEntityId, type WorksId } from '../entityIds';
import type { GameState } from '../GameState';
import { buildersOnWorks, releaseWorksCrew } from '../population/buildingCrews';
import { layTrack } from '../railway/layTrack';
import type { IssueRailwayId } from '../railway/railwayState';
import { placeStation } from '../railway/stations';
import { layRoad } from '../roads/layRoad';
import { secondsPerTick } from '../SimulationSystem';
import { roadGroundOf, trackGroundOf } from './worksGround';
import type { Works, WorksStep } from './worksState';

/** Absorbs floating-point error so 2 work-seconds at one per second take exactly 20 ticks. */
const completionTolerance = 1e-9;

export function advanceWorks(state: GameState, data: GameData): void {
  for (const works of Object.values(state.works)) {
    const step = works.remainingSteps[0];
    if (step === undefined) {
      finishWorks(state, works);
      continue;
    }
    if (isWaitingForWorks(state, works)) {
      continue;
    }
    works.workDoneOnStepSeconds += secondsPerTick(data) * worksWorkRate(state, data, works);
    if (works.workDoneOnStepSeconds + completionTolerance >= step.workRequiredSeconds) {
      finishStep(state, data, works, step);
    }
  }
}

/** Work-seconds the works gain per second right now, from the company crew and the builders on them. */
export function worksWorkRate(state: GameState, data: GameData, works: Works): number {
  return constructionWorkRateFor(state, data, works.islandId, buildersOnWorks(state, works));
}

/** How much of the works is done, from 0 to 1, counting the step under way. */
export function worksProgress(works: Works): number {
  const stepsLeft = works.remainingSteps.length;
  const total = works.stepsFinished + stepsLeft;
  const current = works.remainingSteps[0];
  const partOfCurrent = current === undefined ? 0 : Math.min(1, works.workDoneOnStepSeconds / Math.max(current.workRequiredSeconds, completionTolerance));
  return total === 0 ? 1 : (works.stepsFinished + partOfCurrent) / total;
}

/** True while any works these are queued behind is still open. */
export function isWaitingForWorks(state: GameState, works: Works): boolean {
  return (works.waitsForWorksIds ?? []).some((id) => state.works[id] !== undefined);
}

/** Opens works for steps already paid for, queued behind `waitsForWorksIds`. Returns the new works' id. */
export function openWorks(state: GameState, kind: Works['kind'], islandId: string, steps: readonly WorksStep[], waitsForWorksIds: readonly WorksId[] = []): WorksId {
  const works: Works = {
    id: issueEntityId(state, 'works'),
    kind,
    islandId,
    paidByIslandId: islandId,
    remainingSteps: [...steps],
    stepsFinished: 0,
    workDoneOnStepSeconds: 0,
    builderWorkerIds: [],
    waitsForWorksIds: [...waitsForWorksIds],
  };
  state.works[works.id] = works;
  return works.id;
}

/**
 * Stops the works: every step not yet built is refunded in full, and the
 * crew is let go. Built steps stay. Works queued behind them are cancelled
 * too, since what they join will not be built.
 */
export function cancelWorks(state: GameState, data: GameData, works: Works): void {
  const refund = works.remainingSteps.reduce((total, step) => addAmounts(total, step.cost), {});
  storeOnIsland(state, data, works.paidByIslandId, refund);
  works.remainingSteps = [];
  finishWorks(state, works);
  for (const queued of Object.values(state.works)) {
    if ((queued.waitsForWorksIds ?? []).includes(works.id)) {
      cancelWorks(state, data, queued);
    }
  }
}

export function issueRailwayIdFor(state: GameState): IssueRailwayId {
  return (category) => issueEntityId(state, category);
}

function finishStep(state: GameState, data: GameData, works: Works, step: WorksStep): void {
  if (!layStep(state, data, works, step)) {
    cancelWorks(state, data, works);
    return;
  }
  works.remainingSteps.shift();
  works.stepsFinished += 1;
  works.workDoneOnStepSeconds = 0;
  if (step.branchOrBridgeTiles > 0) {
    state.statistics.branchAndBridgeTrackTilesBuilt += step.branchOrBridgeTiles;
  }
  if (works.remainingSteps.length === 0) {
    finishWorks(state, works);
  }
}

/** Puts the step into the world through the module's own rules; false if they no longer allow it. */
function layStep(state: GameState, data: GameData, works: Works, step: WorksStep): boolean {
  switch (works.kind) {
    case 'track':
      return layTrack(trackGroundOf(state, works.id), state.railways, step.routeTiles, data.railway, issueRailwayIdFor(state)).laid;
    case 'road':
      return layRoad(roadGroundOf(state, works.id), state.roads, step.routeTiles, data.roads).laid;
    case 'station': {
      const railway = state.railways[works.islandId];
      const tile = step.tiles[0];
      return railway !== undefined && tile !== undefined && placeStation(railway, tile, data.railway, issueRailwayIdFor(state)).placed;
    }
  }
}

function finishWorks(state: GameState, works: Works): void {
  releaseWorksCrew(state, works);
  delete state.works[works.id];
}
