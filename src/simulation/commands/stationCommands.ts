// The placeStation and removeStation commands.
//
// A station goes on a straight tile of finished track that is not a bridge,
// level crossing or junction (see railway/stations). It is paid for at once
// and built as works of one step; until it is finished trains pass the tile
// by. Removing a station refunds its whole cost and puts the goods on its
// platform into the island's storehouses (see economy/islandStorage). Goods aboard
// trains bound for it are unloaded at the next station they call at, and
// workers travelling to or from it give up their journey (see trains/trainCargo,
// trains/trainPassengers).

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import { addAmounts, isNothing } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { removeStation } from '../railway/stations';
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
  if (found === null) {
    return refused('stationNotFound');
  }
  const refund = removeStation(found.railway, command.stationId, data.railway) ?? {};
  storeOnIsland(state, data, found.railway.islandId, addAmounts(refund, found.station.storage));
  return succeeded();
}
