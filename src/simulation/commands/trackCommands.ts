// The layCircuit and removeTrack commands.
//
// Laying: the circuit the router offered while the player drew is planned
// again on the ground as it is now (see works/worksPreviews), paid for at
// once from the island's storehouses and opened as works that builders lay
// step by step; it joins the railway, whole, when the last step is done.
// Removing: the stretch of track through a tile comes up at once, with
// whatever it leaves cut off, and its whole cost is refunded; stations on it
// go, circuits being built from it are cancelled (refunded in full), and
// trains on it are set down elsewhere, or refunded with their goods if the
// smaller network cannot hold them (see trains/trainsOffTrack).

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { layCircuit, removeTrackStretch } from '../loopRailway';
import { tileKey } from '../railway/tileSteps';
import { issueRailwayIdFor, railwayOfIsland } from '../trains/islandRailways';
import { settleTrainTakenOff } from '../trains/trainsOffTrack';
import { plannedWorldOf } from '../works/plannedWorld';
import { previewCircuit } from '../works/worksPreviews';
import { dropWorksOfCircuits, openWorks } from '../works/worksSystem';
import { tileAt } from '../world/tileMap';
import { type CommandResult, type LayCircuitCommand, type RemoveTrackCommand, refused, refusedWith, succeeded } from './commandTypes';
import { settleStationRemoved } from './stationCommands';

export function layCircuitCommand(state: GameState, data: GameData, command: LayCircuitCommand): CommandResult {
  const input = { kind: command.circuitKind, routeTiles: command.routeTiles, returnLegTileKeys: new Set(command.returnLegTiles.map(tileKey)) };
  const { plan, steps, waitsForWorksIds } = previewCircuit(state, data, input);
  const firstRefusal = plan.refusals[0];
  if (firstRefusal !== undefined) {
    return refusedWith(
      firstRefusal.reason === 'cannotAfford'
        ? { reason: 'cannotAfford', missingResources: firstRefusal.missingResources }
        : { reason: 'trackNotBuildable', trackRefusal: firstRefusal },
    );
  }
  if (!plan.isBuildable || steps.length === 0 || plan.islandId === null) {
    return refusedWith({ reason: 'trackNotBuildable', trackRefusal: { reason: 'dragTooShort', tile: command.routeTiles[0] ?? { column: 0, row: 0 } } });
  }
  const railway = railwayOfIsland(state, plan.islandId);
  const laid = layCircuit(plannedWorldOf(state, data).trackGround, railway, input, data.railway, issueRailwayIdFor(state));
  if (!laid.laid) {
    return refusedWith({ reason: 'trackNotBuildable', trackRefusal: laid.refusal });
  }
  takeFromIslandStorage(state, data, plan.islandId, plan.cost);
  return succeeded(openWorks(state, 'track', plan.islandId, steps, waitsForWorksIds, laid.circuit.id));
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
  dropWorksOfCircuits(state, result.cancelledCircuitIds);
  result.removedStations.forEach((station) => settleStationRemoved(state, data, railway, station));
  storeOnIsland(state, data, railway.islandId, result.totalRefund);
  result.refundedTrains.forEach((train) => settleTrainTakenOff(state, data, railway, train, {}));
  return succeeded();
}

