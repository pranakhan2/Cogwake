// The free first train: the moment an island's first loop is finished, the
// company sends a train free of charge, set down on the loop ready to go
// about its work. It happens once per island (firstTrainGrant). An island
// already running a train of its own counts as granted. With no clear place
// at that moment it comes on at the first gap (trainDeliveries).

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { IssueLoopRailwayId, LoopRailway } from './loopRailwayState';
import { buyLoopTrain } from './trainPurchase';

export function grantFirstTrainIfDue(railway: LoopRailway, settings: LoopRailwaySettings, issueId: IssueLoopRailwayId, tick: number): LoopRailwayEvent[] {
  if (railway.firstTrainGrant !== null || Object.keys(railway.track).length === 0) {
    return [];
  }
  if (Object.keys(railway.trains).length > 0 || railway.trainsOnTheWay.length > 0) {
    railway.firstTrainGrant = { freeTrainId: null, grantedAtTick: tick };
    return [];
  }
  const result = buyLoopTrain(railway, settings.track.trains.freeFirstTrainWagons, settings, issueId);
  if (!result.bought) {
    return [];
  }
  railway.firstTrainGrant = { freeTrainId: result.train.id, grantedAtTick: tick };
  return [{ kind: 'firstTrainGranted', trainId: result.train.id }];
}

export function hasFirstLoopTrainBeenGranted(railway: LoopRailway | undefined): boolean {
  return (railway?.firstTrainGrant ?? null) !== null;
}
