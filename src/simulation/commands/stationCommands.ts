// The placeStation and removeStation commands.
//
// A station goes on plain straight track in service, clear of junctions, so
// the longest train standing there blocks none (see loopRailway/loopStations).
// It is paid for at once and built as works of one step; until it is
// finished trains pass the tile by. Removing a station refunds its whole
// cost and puts the goods in its yard and on its platform into the island's
// storehouses (see economy/islandStorage). Goods aboard trains bound for it
// come off at their next call, and workers waiting there or riding to it
// give up their journey (see trains/trainPassengers).

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import { isNothing } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { removeLoopStation, type LoopRailway, type LoopStation } from '../loopRailway';
import { goodsAtStation } from '../trains/platformExchange';
import { findStation } from '../trains/trainLookup';
import { previewStation } from '../works/worksPreviews';
import { openWorks } from '../works/worksSystem';
import { type CommandResult, type PlaceStationCommand, type RemoveStationCommand, refused, refusedWith, succeeded } from './commandTypes';

export function placeStationCommand(state: GameState, data: GameData, command: PlaceStationCommand): CommandResult {
  const preview = previewStation(state, data, command.tile);
  if (preview.refusal !== null || preview.islandId === null) {
    return refusedWith({ reason: 'stationNotPlaceable', stationRefusal: preview.refusal ?? 'noTrackHere' });
  }
  if (!isNothing(preview.missingResources)) {
    return refusedWith({ reason: 'cannotAfford', missingResources: preview.missingResources });
  }
  takeFromIslandStorage(state, data, preview.islandId, preview.cost);
  return succeeded(openWorks(state, 'station', preview.islandId, [preview.step]));
}

export function removeStationCommand(state: GameState, data: GameData, command: RemoveStationCommand): CommandResult {
  const found = findStation(state, command.stationId);
  const removed = found === null ? null : removeLoopStation(found.railway, command.stationId, data.railway);
  if (found === null || removed === null) {
    return refused('stationNotFound');
  }
  storeOnIsland(state, data, found.railway.islandId, removed.refund);
  settleStationRemoved(state, data, found.railway, removed.station);
  return succeeded();
}

/** Everything a removed station held goes into island storage; its waiting passengers give up. */
export function settleStationRemoved(state: GameState, data: GameData, railway: LoopRailway, station: LoopStation): void {
  storeOnIsland(state, data, railway.islandId, goodsAtStation(station));
}

