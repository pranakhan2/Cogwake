// Stations: platforms on a straight piece of laid track (docs/GAME_DESIGN.md section 8,
// "One railway per island"). Not on a curve, a junction, a bridge or a level
// crossing; a buffer stop counts as straight, so a branch may end at a
// station. Removing a station sends any train standing there on its way and
// forgets it from every train's orders.

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { describeLayout } from './railwayLayout';
import type { IssueRailwayId, Railway, RailwayStation, RailwayStationId } from './railwayState';
import { isStraightRun, trackPieceAt } from './trackPieces';
import { scaledDown } from './trainPurchase';
import { copyTile } from './tileSteps';

export type StationRefusal =
  | 'noTrackHere'
  | 'needsStraightTrack' // A curve or a junction.
  | 'notOnBridge'
  | 'notOnLevelCrossing'
  | 'alreadyAStation';

export function findStationRefusal(railway: Railway, tile: TileCoordinate): StationRefusal | null {
  const piece = trackPieceAt(describeLayout(railway), tile);
  if (piece === null) {
    return 'noTrackHere';
  }
  if (piece.stationId !== null) {
    return 'alreadyAStation';
  }
  if (piece.isBridge) {
    return 'notOnBridge';
  }
  if (piece.hasLevelCrossing) {
    return 'notOnLevelCrossing';
  }
  return isStraightRun(piece.shape) ? null : 'needsStraightTrack';
}

export type StationResult =
  | { readonly placed: true; readonly station: RailwayStation; readonly cost: ResourceAmounts }
  | { readonly placed: false; readonly refusal: StationRefusal };

export function placeStation(railway: Railway, tile: TileCoordinate, settings: RailwaySettings, issueId: IssueRailwayId): StationResult {
  const refusal = findStationRefusal(railway, tile);
  if (refusal !== null) {
    return { placed: false, refusal };
  }
  const station: RailwayStation = { id: issueId('railwayStation'), tile: copyTile(tile), storage: {} };
  railway.stations[station.id] = station;
  return { placed: true, station, cost: { ...settings.stationCost } };
}

/** Removes the station; returns its refund, or null if there is no such station. The caller deals with goods on its platform. */
export function removeStation(railway: Railway, stationId: RailwayStationId, settings: RailwaySettings): ResourceAmounts | null {
  if (railway.stations[stationId] === undefined) {
    return null;
  }
  delete railway.stations[stationId];
  for (const train of Object.values(railway.trains)) {
    if (train.activity.kind === 'atStation' && train.activity.stationId === stationId) {
      train.activity = { kind: 'running' };
    }
    train.overrides.skippedStationIds = train.overrides.skippedStationIds.filter((id) => id !== stationId);
    delete train.overrides.stationCargoOrders[stationId];
  }
  return scaledDown(settings.stationCost, settings.stationRefundFraction);
}
