// The layTrack and removeTrack commands.
//
// Laying: the drawn track is planned on the ground as it is (finished track,
// buildings, roads and tiles promised to other works; see works/worksPreviews),
// paid for at once from the island's storehouses and opened as works that
// builders lay step by step from the end nearest the existing railway. Track
// drawn on from unfinished works is queued behind them (see works/plannedWorld).
// Removing: finished track comes up at once and part of its cost is
// refunded; trains on it are set down elsewhere, and any for which no room
// is left are taken off and refunded with their goods (see trains/trainsOffTrack).

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { removeTrack } from '../railway/trackRemoval';
import { settleTrainsTakenOff } from '../trains/trainsOffTrack';
import { islandOfDrag, previewTrack } from '../works/worksPreviews';
import { openWorks } from '../works/worksSystem';
import { type CommandResult, type LayTrackCommand, type RemoveTrackCommand, refusedWith, succeeded } from './commandTypes';

export function layTrackCommand(state: GameState, data: GameData, command: LayTrackCommand): CommandResult {
  const { plan, steps, waitsForWorksIds } = previewTrack(state, data, command.drawnTiles);
  const firstRefusal = plan.refusals[0];
  if (firstRefusal !== undefined) {
    return refusedWith(
      firstRefusal.reason === 'cannotAfford'
        ? { reason: 'cannotAfford', missingResources: firstRefusal.missingResources }
        : { reason: 'trackNotBuildable', trackRefusal: firstRefusal },
    );
  }
  if (!plan.isBuildable || steps.length === 0 || plan.islandId === null) {
    return refusedWith({ reason: 'trackNotBuildable', trackRefusal: { reason: 'dragTooShort', tile: command.drawnTiles[0] ?? { column: 0, row: 0 } } });
  }
  takeFromIslandStorage(state, data, plan.islandId, steps.reduce((total, step) => addAmounts(total, step.cost), {}));
  return succeeded(openWorks(state, 'track', plan.islandId, steps, waitsForWorksIds));
}

export function removeTrackCommand(state: GameState, data: GameData, command: RemoveTrackCommand): CommandResult {
  const islandId = islandOfDrag(state, command.drawnTiles);
  const railway = islandId === null ? undefined : state.railways[islandId];
  if (railway === undefined) {
    return refusedWith({ reason: 'noRailwayOnIsland' });
  }
  const result = removeTrack(railway, command.drawnTiles, data.railway);
  if (!result.removed) {
    return refusedWith({ reason: 'trackNotRemovable', removalRefusal: result.refusal });
  }
  storeOnIsland(state, data, railway.islandId, result.refund);
  settleTrainsTakenOff(state, data, railway, result.trains.trainsTakenOff);
  return succeeded();
}
