// The free first train (docs/GAME_DESIGN.md section 8, "Trains"): on every
// island, the moment its first loop of track is finished, the company sends
// a train free of charge, set down on the loop ready to run. It happens once
// per island and is remembered on the railway (firstTrainGrant), so the
// interface and sound can mark the arrival. Further trains are bought as
// before.
//
// An island that already runs a train of its own when its loop closes (a
// player who bought one on an open line, or a save from before the rule)
// counts as granted and gets nothing more. An island with a finished loop
// and no train, as in an older save, gets its train on the first tick.
// If the loop has no gap for the train right now, it comes on a later tick.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { issueRailwayIdFor } from '../works/worksSystem';
import type { Railway } from './railwayState';
import { buyTrain } from './trainPurchase';

export function grantFirstTrains(state: GameState, data: GameData): void {
  for (const railway of Object.values(state.railways)) {
    grantFirstTrain(state, data, railway);
  }
}

function grantFirstTrain(state: GameState, data: GameData, railway: Railway): void {
  if (railway.firstTrainGrant !== undefined || !railway.mainLine.isLoop) {
    return;
  }
  if (Object.keys(railway.trains).length > 0) {
    railway.firstTrainGrant = { freeTrainId: null, grantedAtTick: state.tick };
    return;
  }
  const result = buyTrain(railway, data.railway.trains.freeFirstTrainWagons, data.railway, issueRailwayIdFor(state));
  if (result.bought) {
    railway.firstTrainGrant = { freeTrainId: result.train.id, grantedAtTick: state.tick };
  }
}

/** True once the island's free first train has been handed over (or the island had a train of its own when its loop closed). */
export function hasFirstTrainBeenGranted(railway: Railway | undefined): boolean {
  return railway?.firstTrainGrant !== undefined;
}
