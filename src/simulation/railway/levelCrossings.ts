// The railway side of a level crossing: roads planning decides where a road
// may cross the track (see roads/roadChecks), and calls this to record it on
// the track tile, so the railway's own state is only changed through its API.

import type { TileCoordinate } from '../world/worldState';
import { allTrackTiles } from './railwayLayout';
import type { Railway } from './railwayState';
import { sameTile } from './tileSteps';

/** Marks or clears the level crossing on a track tile; false if the railway has no track there. */
export function setLevelCrossing(railway: Railway, tile: TileCoordinate, hasLevelCrossing: boolean): boolean {
  const trackTile = allTrackTiles(railway).find((candidate) => sameTile(candidate.tile, tile));
  if (trackTile === undefined) {
    return false;
  }
  trackTile.hasLevelCrossing = hasLevelCrossing;
  return true;
}
