// Looking the railway's track up by tile, for the rest of the game: roads
// (which cross track only square-on over plain straight track in service),
// building placement, cart and walking routes. Dormant track (laid or
// still being laid) counts as track too, though trains do not use it. Level
// crossings are recorded here, so roads change the railway only through
// its own functions.

import { sameTile, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { loopTrackPiecesOf, type LoopTrackPiece } from './loopTrackPieces';
import type { DormantTrackTile, LoopRailway, LoopTrackTile } from './loopRailwayState';

/** Every tile of track, in service or dormant. */
export function everyTrackTile(railway: LoopRailway): (LoopTrackTile | DormantTrackTile)[] {
  return [...Object.values(railway.track), ...Object.values(railway.dormantTrack)];
}

/** The keys (tileKey) of every tile of track, in service or dormant. */
export function trackTileKeys(railway: LoopRailway | undefined): Set<string> {
  return new Set(railway === undefined ? [] : [...Object.keys(railway.track), ...Object.keys(railway.dormantTrack)]);
}

/**
 * Finds the piece of built track on a tile: in service, or dormant
 * (inService false). Tiles of stretches still being laid are left out: the
 * works keep other building off them through their reserved tiles, which
 * spare the road works a stretch is queued behind (see worksGround).
 */
export function trackPieceFinder(railway: LoopRailway | undefined): (tile: TileCoordinate) => LoopTrackPiece | null {
  if (railway === undefined) {
    return () => null;
  }
  const built = loopTrackPiecesOf(railway).filter((piece) => piece.stretchId === null);
  const pieceByKey = new Map(built.map((piece) => [tileKey(piece.tile), piece]));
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

/** The keys (tileKey) of every tile of dormant track: no road may cross it until it is in service. */
export function dormantTileKeys(railway: LoopRailway): Set<string> {
  return new Set(Object.keys(railway.dormantTrack));
}
