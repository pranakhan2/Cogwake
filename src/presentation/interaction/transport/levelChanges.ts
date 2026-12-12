// Where a planned route changes level between neighbouring tiles, for the
// chevrons that point uphill along it. Only edges touching new track or road
// count: the climb onto what is already laid shows, the old line's does not.

import type { TileCoordinate } from '../../../simulation';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import type { LevelChange } from './planMarkers';

export function levelChangesAlong(
  routeTiles: readonly TileCoordinate[],
  newTiles: readonly { readonly tile: TileCoordinate; readonly railLevel: number }[],
  levelOutsideRoute: (tile: TileCoordinate) => number,
): LevelChange[] {
  const newLevelByKey = new Map(newTiles.map((trackTile) => [tileKeyOf(trackTile.tile), trackTile.railLevel]));
  const levelAt = (tile: TileCoordinate) => newLevelByKey.get(tileKeyOf(tile)) ?? levelOutsideRoute(tile);
  const changes: LevelChange[] = [];
  for (let index = 1; index < routeTiles.length; index += 1) {
    const from = routeTiles[index - 1];
    const to = routeTiles[index];
    if (from === undefined || to === undefined || (!newLevelByKey.has(tileKeyOf(from)) && !newLevelByKey.has(tileKeyOf(to)))) {
      continue;
    }
    const fromLevel = levelAt(from);
    const toLevel = levelAt(to);
    if (fromLevel !== toLevel) {
      changes.push({ from, to, fromLevel, toLevel });
    }
  }
  return changes;
}
