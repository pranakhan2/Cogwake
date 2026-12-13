// The layStretch and removeTrack commands.
//
// Laying: the stretch the router offered while the player drew is planned
// again on the ground as it is now (see works/worksPreviews), paid for at
// once from the island's storehouses and opened as works that builders lay
// tile by tile. It is dormant track from the start; its line wakes once it
// is built and closed (docs/LOOP_RAILWAY.md).
// Removing: a dormant line comes up whole, with the stretches still being
// laid on it; a stretch in service comes up and whatever it leaves off
// every circuit goes dormant, its stations closing. Everything that comes
// up is refunded in full; trains on track that comes up or goes dormant are
// set down elsewhere, or refunded with their goods if the smaller network
// cannot hold them (see trains/trainsOffTrack). What is left dormant wakes
// at once if it is a closed line on its own.

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { layStretch, removeTrackStretch, wakeReadyTrack } from '../loopRailway';
import { issueRailwayIdFor, railwayOfIsland } from '../trains/islandRailways';
import { handleRailwayEvent } from '../trains/railwaySystem';
import { settleTrainTakenOff } from '../trains/trainsOffTrack';
import { plannedWorldOf } from '../works/plannedWorld';
import { previewStretch } from '../works/worksPreviews';
import { dropWorksOfStretches, openWorks } from '../works/worksSystem';
import { tileAt } from '../world/tileMap';
import { type CommandResult, type LayStretchCommand, type RemoveTrackCommand, refused, refusedWith, succeeded } from './commandTypes';
import { settleStationRemoved } from './stationCommands';

export function layStretchCommand(state: GameState, data: GameData, command: LayStretchCommand): CommandResult {
  const { plan, steps, waitsForWorksIds } = previewStretch(state, data, command.lineTiles);
  const firstRefusal = plan.refusals[0];
  if (firstRefusal !== undefined) {
    return refusedWith(
      firstRefusal.reason === 'cannotAfford'
        ? { reason: 'cannotAfford', missingResources: firstRefusal.missingResources }
        : { reason: 'trackNotBuildable', trackRefusal: firstRefusal },
    );
  }
  if (!plan.isBuildable || steps.length === 0 || plan.islandId === null) {
    return refusedWith({ reason: 'trackNotBuildable', trackRefusal: { reason: 'dragTooShort', tile: command.lineTiles[0] ?? { column: 0, row: 0 } } });
  }
  const railway = railwayOfIsland(state, plan.islandId);
  const laid = layStretch(plannedWorldOf(state, data).trackGround, railway, plan.lineTiles, data.railway, issueRailwayIdFor(state));
  if (!laid.laid) {
    return refusedWith({ reason: 'trackNotBuildable', trackRefusal: laid.refusal });
  }
  takeFromIslandStorage(state, data, plan.islandId, plan.cost);
  return succeeded(openWorks(state, 'track', plan.islandId, steps, waitsForWorksIds, laid.stretch.id));
}

export function removeTrackCommand(state: GameState, data: GameData, command: RemoveTrackCommand): CommandResult {
  const islandId = tileAt(state.map, command.tile)?.islandId ?? null;
  const railway = islandId === null ? undefined : state.railways[islandId];
  if (railway === undefined) {
    return refused('noRailwayOnIsland');
  }
  const result = removeTrackStretch(railway, command.tile, data.railway);
  if (result === null) {
    return refused('noTrackHere');
  }
  dropWorksOfStretches(state, result.cancelledStretchIds);
  [...result.removedStations, ...result.closedStations].forEach((station) => settleStationRemoved(state, data, railway, station));
  storeOnIsland(state, data, railway.islandId, result.totalRefund);
  result.refundedTrains.forEach((train) => settleTrainTakenOff(state, data, railway, train, {}));
  wakeReadyTrack(railway, data.railway, issueRailwayIdFor(state), state.tick).forEach((event) => handleRailwayEvent(state, data, railway, event));
  return succeeded();
}
