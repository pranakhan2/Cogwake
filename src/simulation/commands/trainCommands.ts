// The train commands: buying, removing and refitting trains. Trains are
// bought, refitted and removed at once, paid for from and refunded into the
// island's storehouses. There are no orders to give: trains route
// themselves by supply and demand (docs/LOOP_RAILWAY.md). Goods and
// passengers aboard a train taken off are put into storage or set down idle
// (see trains/trainsOffTrack).

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { buyLoopTrain, fitSteelLocomotive, refitLoopTrain, removeLoopTrain } from '../loopRailway';
import { issueRailwayIdFor } from '../trains/islandRailways';
import { findTrain } from '../trains/trainLookup';
import { settleTrainTakenOff } from '../trains/trainsOffTrack';
import type { BuyTrainCommand, CommandResult, FitSteelLocomotiveCommand, RemoveTrainCommand, SetTrainWagonsCommand } from './commandTypes';
import { refused, refusedWith, succeeded } from './commandTypes';
import { previewSteelLocomotive, previewTrainPurchase, previewTrainRefit } from './railwayPreviews';

export function buyTrainCommand(state: GameState, data: GameData, command: BuyTrainCommand): CommandResult {
  const railway = state.railways[command.islandId];
  if (railway === undefined) {
    return refused('noRailwayOnIsland');
  }
  const preview = previewTrainPurchase(state, data, command.islandId, command.wagons);
  if (preview.refusal !== null) {
    return refusedWith(preview.refusal);
  }
  const result = buyLoopTrain(railway, command.wagons, data.railway, issueRailwayIdFor(state), command.nearTile);
  if (!result.bought) {
    return refusedWith({ reason: 'trainNotBought', purchaseRefusal: result.refusal });
  }
  takeFromIslandStorage(state, data, command.islandId, result.cost);
  return succeeded(result.train.id);
}

export function removeTrainCommand(state: GameState, data: GameData, command: RemoveTrainCommand): CommandResult {
  const found = findTrain(state, command.trainId);
  const removed = found === null ? null : removeLoopTrain(found.railway, command.trainId, data.railway);
  if (found === null || removed === null) {
    return refused('trainNotFound');
  }
  settleTrainTakenOff(state, data, found.railway, removed.train, removed.refund);
  return succeeded();
}

export function setTrainWagonsCommand(state: GameState, data: GameData, command: SetTrainWagonsCommand): CommandResult {
  const found = findTrain(state, command.trainId);
  if (found === null) {
    return refused('trainNotFound');
  }
  const preview = previewTrainRefit(state, data, command.trainId, command.wagons);
  if (preview.refusal !== null) {
    return refusedWith(preview.refusal);
  }
  const result = refitLoopTrain(found.railway, command.trainId, command.wagons, data.railway);
  if (!result.refitted) {
    return result.refusal === 'noSuchTrain' ? refused('trainNotFound') : refusedWith({ reason: 'trainNotRefitted', refitRefusal: result.refusal });
  }
  takeFromIslandStorage(state, data, found.railway.islandId, result.extraCost);
  storeOnIsland(state, data, found.railway.islandId, result.refund);
  return succeeded();
}

export function fitSteelLocomotiveCommand(state: GameState, data: GameData, command: FitSteelLocomotiveCommand): CommandResult {
  const found = findTrain(state, command.trainId);
  if (found === null) {
    return refused('trainNotFound');
  }
  const preview = previewSteelLocomotive(state, data, command.trainId);
  if (preview.refusal !== null) {
    return refusedWith(preview.refusal);
  }
  fitSteelLocomotive(found.train);
  takeFromIslandStorage(state, data, found.railway.islandId, preview.cost);
  return succeeded();
}
