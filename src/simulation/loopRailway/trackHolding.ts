// Which train holds each tile: the tiles it touches, the tile its front is
// heading into, and the track it has reserved ahead. No two trains ever
// hold the same tile; that is the safety rule everything else keeps.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { touchedTiles } from '../railway/trainTrail';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopTrain, LoopTrainId } from './loopRailwayState';
import { loopTrainLengthTiles } from './loopTrainPhysics';
import type { TrackNetwork } from './trackNetwork';

/** The train holding each tile, keyed by tileKey. */
export type TrackHolding = Map<string, LoopTrainId>;

export function heldTilesOf(train: LoopTrain, settings: LoopRailwaySettings): TileCoordinate[] {
  const touched = touchedTiles(train.trail, loopTrainLengthTiles(train, settings));
  const front = train.trail.tiles[0];
  const withFront = front === undefined || touched.some((tile) => tileKey(tile) === tileKey(front)) ? touched : [front, ...touched];
  return [...train.reservedTiles, ...withFront];
}

export function holdingOf(railway: LoopRailway, settings: LoopRailwaySettings): TrackHolding {
  const holding: TrackHolding = new Map();
  for (const train of Object.values(railway.trains)) {
    markHeld(holding, train, settings);
  }
  return holding;
}

export function markHeld(holding: TrackHolding, train: LoopTrain, settings: LoopRailwaySettings): void {
  for (const tile of heldTilesOf(train, settings)) {
    holding.set(tileKey(tile), train.id);
  }
}

export function releaseHeld(holding: TrackHolding, trainId: LoopTrainId): void {
  for (const [key, holder] of holding) {
    if (holder === trainId) {
      holding.delete(key);
    }
  }
}

export function isHeldByAnother(holding: TrackHolding, tile: TileCoordinate, trainId: LoopTrainId): boolean {
  const holder = holding.get(tileKey(tile));
  return holder !== undefined && holder !== trainId;
}

/** The network index of the last tile the train holds ahead: its last reserved tile, or the tile its front is heading into. */
export function lastHeldIndex(network: TrackNetwork, train: LoopTrain): number | undefined {
  const last = train.reservedTiles[train.reservedTiles.length - 1] ?? train.trail.tiles[0];
  return last === undefined ? undefined : network.indexByKey.get(tileKey(last));
}
