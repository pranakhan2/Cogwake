// Converting a version 5 save (the two-way, hand-drawn railway) to the loop
// railway of version 6 (docs/LOOP_RAILWAY.md, "Old saves").
//
// - Each island's railway is converted by the railway module itself
//   (convertOldRailway): a closed main line becomes the first loop, an open
//   one and each branch are closed by a way back laid free, and whatever
//   cannot be closed legally comes up. Everything taken up is refunded in
//   full into the island's storehouses, with the goods it held.
// - Track and station works still being built are cancelled and refunded
//   in full for what was not yet built: the player draws the circuit again.
// - Workers waiting for a train stand idle where they are, and so do those
//   aboard a train that could not be carried over; workers aboard a train
//   carried over get off at its next call and go home from there.
// - The old Close the loop goal, kept on older saves' records, is dropped:
//   every railway is a loop now.

import type { GameData } from '../../game-data';
import { storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { convertOldRailway } from '../loopRailway';
import { releaseWorksCrew } from '../population/buildingCrews';
import type { Railway } from '../loopRailway/oldRailwayState';
import { roadAlignmentLookup } from '../roads/roadAlignment';

export function convertFromVersionFive(state: GameState, data: GameData): GameState {
  const oldRailways = state.railways as unknown as Readonly<Record<IslandId, Railway>>;
  const knownGoals = new Set(data.milestones.map((milestone) => milestone.id));
  const completedMilestoneIds = state.progression.completedMilestoneIds.filter((milestoneId) => knownGoals.has(milestoneId));
  const converted: GameState = { ...state, railways: {}, progression: { ...state.progression, completedMilestoneIds } };
  cancelRailwayWorks(converted, data);
  const ground = { map: state.map, heights: state.heights, roadAt: roadAlignmentLookup(state.roads), reservedTileKeys: new Set<string>() };
  for (const [islandId, old] of Object.entries(oldRailways)) {
    const conversion = convertOldRailway(ground, old, data.railway);
    converted.railways[islandId] = conversion.railway;
    storeOnIsland(converted, data, islandId, addAmounts(conversion.refund, conversion.goodsToHandBack));
    standIdle(converted, conversion.workersToHandBack);
  }
  standIdle(converted, waitingWorkerIds(converted));
  return converted;
}

function cancelRailwayWorks(state: GameState, data: GameData): void {
  for (const works of Object.values(state.works)) {
    if (works.kind === 'road') {
      continue;
    }
    storeOnIsland(state, data, works.paidByIslandId, works.remainingSteps.reduce((total, step) => addAmounts(total, step.cost), {}));
    releaseWorksCrew(state, works);
    delete state.works[works.id];
  }
}

function waitingWorkerIds(state: GameState): string[] {
  return Object.values(state.workers)
    .filter((worker) => worker.activity.kind === 'waitingForTrain')
    .map((worker) => worker.id);
}

function standIdle(state: GameState, workerIds: readonly string[]): void {
  for (const workerId of workerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.activity = { kind: 'idle' };
    }
  }
}

