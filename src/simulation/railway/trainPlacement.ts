// Finding room for a whole train on the main line: for a newly bought train,
// and for trains lifted off track that was removed from under them. A train
// is set down standing still with its front at a tile centre, facing the way
// trains run, wholly on the main line, touching no tile another train
// touches, with a clear tile ahead of it and behind it.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import type { Railway, TrainId, TrainTrail } from './railwayState';
import { trainLengthTiles } from './trainPhysics';
import { touchedTiles } from './trainTrail';
import { tileKey } from './tileSteps';

/** Which train touches each tile, keyed by tileKey. */
export type TrackOccupancy = Map<string, TrainId>;

export function occupancyOf(railway: Railway, settings: RailwaySettings, leaveOut: ReadonlySet<TrainId> = new Set()): TrackOccupancy {
  const occupancy: TrackOccupancy = new Map();
  for (const train of Object.values(railway.trains)) {
    if (!leaveOut.has(train.id)) {
      markTrain(occupancy, train.id, train.trail, trainLengthTiles(train.wagons.length, settings.trains));
    }
  }
  return occupancy;
}

export function markTrain(occupancy: TrackOccupancy, trainId: TrainId, trail: TrainTrail, lengthTiles: number): void {
  for (const tile of touchedTiles(trail, lengthTiles)) {
    occupancy.set(tileKey(tile), trainId);
  }
}

export function unmarkTrain(occupancy: TrackOccupancy, trainId: TrainId): void {
  for (const [key, occupant] of occupancy) {
    if (occupant === trainId) {
      occupancy.delete(key);
    }
  }
}

/** Every place a train of this many wagons could be set down, nearest `nearTile` first (main-line order if none). */
export function freePlacesOnMainLine(
  railway: Railway,
  wagonCount: number,
  occupancy: TrackOccupancy,
  settings: RailwaySettings,
  nearTile: TileCoordinate | null,
): TrainTrail[] {
  const places = candidateFrontIndices(railway)
    .map((frontIndex) => placementWithFrontAt(railway, frontIndex, trainLengthTiles(wagonCount, settings.trains)))
    .filter((place): place is { trail: TrainTrail; clearTiles: TileCoordinate[] } => place !== null)
    .filter((place) => [...place.trail.tiles, ...place.clearTiles].every((tile) => !occupancy.has(tileKey(tile))));
  if (nearTile === null) {
    return places.map((place) => place.trail);
  }
  const distance = (trail: TrainTrail) => {
    const front = trail.tiles[0] ?? nearTile;
    return Math.hypot(front.column - nearTile.column, front.row - nearTile.row);
  };
  return places.map((place) => place.trail).sort((first, second) => distance(first) - distance(second));
}

/** Front positions to try, most downstream first, so trains packed one by one fill the line from its far end. */
function candidateFrontIndices(railway: Railway): number[] {
  const count = railway.mainLine.tiles.length;
  const indices = Array.from({ length: count }, (_unused, index) => index);
  return railway.mainLineDirection === 'alongTileOrder' ? indices.reverse() : indices;
}

function placementWithFrontAt(
  railway: Railway,
  frontIndex: number,
  lengthTiles: number,
): { trail: TrainTrail; clearTiles: TileCoordinate[] } | null {
  const tiles = railway.mainLine.tiles;
  const backwards = railway.mainLineDirection === 'alongTileOrder' ? -1 : 1;
  const trailLength = Math.ceil(lengthTiles) + 1;
  const indexAt = (offset: number): number | null => {
    const raw = frontIndex + offset * backwards;
    if (railway.mainLine.isLoop) {
      return ((raw % tiles.length) + tiles.length) % tiles.length;
    }
    return raw >= 0 && raw < tiles.length ? raw : null;
  };
  const trailIndices = Array.from({ length: trailLength }, (_unused, offset) => indexAt(offset));
  const aheadIndex = indexAt(-1);
  const behindIndex = indexAt(trailLength);
  const usedOnLoop = trailLength + 2;
  if (trailIndices.some((index) => index === null) || (railway.mainLine.isLoop && usedOnLoop > tiles.length)) {
    return null;
  }
  const tileAtIndex = (index: number | null) => (index === null ? null : (tiles[index]?.tile ?? null));
  const trailTiles = trailIndices.map(tileAtIndex).filter((tile): tile is TileCoordinate => tile !== null);
  const clearTiles = [tileAtIndex(aheadIndex), tileAtIndex(behindIndex)].filter((tile): tile is TileCoordinate => tile !== null);
  return { trail: { tiles: trailTiles.map((tile) => ({ ...tile })), frontProgressTiles: 1 }, clearTiles };
}
