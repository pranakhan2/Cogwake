// Looking the railway's track up by tile, for the rest of the game: roads
// (which cross track only square-on over plain straight track in service),
// building placement, cart and walking routes. Track of circuits still being
// built counts as track too, though trains do not use it yet. Level
// crossings are recorded here, so roads change the railway only through
// its own functions.

import { sameTile, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { plannedTrackOf } from './circuitApplication';
import { loopTrackPiecesOf, type LoopTrackPiece } from './loopTrackPieces';
import type { LoopRailway, LoopTrackTile } from './loopRailwayState';

/** Every tile of track, in service or being built. */
export function everyTrackTile(railway: LoopRailway): LoopTrackTile[] {
  return Object.values(plannedTrackOf(railway));
}

/** The keys (tileKey) of every tile of track, in service or being built. */
export function trackTileKeys(railway: LoopRailway | undefined): Set<string> {
  return new Set(railway === undefined ? [] : Object.keys(plannedTrackOf(railway)));
}

/** Finds the piece on a tile: in service, or laid on a circuit still being built (inService false). */
export function trackPieceFinder(railway: LoopRailway | undefined): (tile: TileCoordinate) => LoopTrackPiece | null {
  if (railway === undefined) {
    return () => null;
  }
  const pieceByKey = new Map(loopTrackPiecesOf(railway).map((piece) => [tileKey(piece.tile), piece]));
  return (tile) => pieceByKey.get(tileKey(tile)) ?? null;
}

/** True where a road may cross: plain straight track in service, with no station, bridge or junction. */
export function isCrossableTrack(piece: LoopTrackPiece): boolean {
  return piece.inService && piece.shape === 'straight' && piece.stationId === null && !piece.isBridge;
}

/** Marks or clears the level crossing on a tile of track in service; false if there is none there. */
export function setLevelCrossing(railway: LoopRailway, tile: TileCoordinate, hasLevelCrossing: boolean): boolean {
  const key = tileKey(tile);
  const trackTile = railway.track[key];
  if (trackTile === undefined || !sameTile(trackTile.tile, tile)) {
    return false;
  }
  // A new record, so indexes kept by record (planned track) are rebuilt.
  railway.track = { ...railway.track, [key]: { ...trackTile, hasLevelCrossing } };
  railway.trackRevision += 1;
  return true;
}

/** The keys (tileKey) of every tile of the circuits still being built: no road may cross them until they are in service. */
export function tileKeysBeingBuilt(railway: LoopRailway): Set<string> {
  return new Set(Object.values(railway.unfinishedCircuits).flatMap((circuit) => circuit.tiles.map((trackTile) => tileKey(trackTile.tile))));
}
