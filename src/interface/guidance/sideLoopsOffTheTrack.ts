// Side loops the goal card can suggest anywhere along the track, not
// towards one place: drawn the way a player would, from the track out to
// free ground a little way off it and back onto the track a few tiles
// along. The goal card only nudges (where to start, the far point, where to
// come back); the line is worked out here so it suggests only what could be
// built and would wake, and can say what it costs. Used where the track has
// no room for a station, where the train has nothing to fetch, and where the
// shore lies too close to the track for a side loop towards it.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, routeStretchFor, tileAt, type GameState, type StretchPlan, type TileCoordinate } from '../../simulation';
import { tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';

/** A side loop the guidance has in mind, and the far point to draw out past. */
export interface SuggestedSideLoop {
  readonly plan: StretchPlan;
  readonly towards: TileCoordinate;
}

/** How far from the track the far point lies on free ground, unless the caller asks for farther. */
const nearestFarPointTiles = 3;
const usualFarthestFarPointTiles = 6;
/** Routing a side loop takes a moment: only this many far points are tried, nearest `nearTile` first, and this many places to come back on each. */
const farPointsTried = 8;
const rejoinsTried = 3;
/** The line comes back onto the track this far (or farther) along from where it left. */
const fewestTilesBetweenEnds = 4;
const mostTilesBetweenEnds = 10;

/**
 * The first side loop that can be built once paid for, would wake, and
 * that `isWanted` accepts, drawn out to free ground off the track that
 * `isFarPoint` allows, at most `farthestFarPointTiles` away; null if none
 * of those tried will do.
 */
export function sideLoopOffTheTrack(
  state: GameState,
  data: GameData,
  trackTiles: readonly TileCoordinate[],
  nearTile: TileCoordinate,
  isFarPoint: (tile: TileCoordinate) => boolean,
  isWanted: (plan: StretchPlan) => boolean,
  farthestFarPointTiles = usualFarthestFarPointTiles,
): SuggestedSideLoop | null {
  if (trackTiles.length === 0) {
    return null;
  }
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const farPoints = tilesOfIsland(state, homeIslandId)
    .filter((tile) => tileAt(state.map, tile)?.buildingId === null && distanceToTrack(tile) >= nearestFarPointTiles && distanceToTrack(tile) <= farthestFarPointTiles)
    .filter(isFarPoint)
    .sort((first, second) => chebyshevDistanceTiles(first, nearTile) - chebyshevDistanceTiles(second, nearTile))
    .slice(0, farPointsTried);
  for (const farPoint of farPoints) {
    const plan = sideLoopThrough(state, data, trackTiles, farPoint, isWanted);
    if (plan !== null) {
      return { plan, towards: farPoint };
    }
  }
  return null;
}

/**
 * A side loop from the track tile nearest the far point, out through it and
 * back onto the track a few tiles along, that would wake once built and
 * that `isWanted` accepts, whatever it costs; null if none tried will do.
 */
export function sideLoopThrough(
  state: GameState,
  data: GameData,
  trackTiles: readonly TileCoordinate[],
  farPoint: TileCoordinate,
  isWanted: (plan: StretchPlan) => boolean = () => true,
): StretchPlan | null {
  const nearestFirst = (tile: TileCoordinate) => [...trackTiles].sort((first, second) => chebyshevDistanceTiles(first, tile) - chebyshevDistanceTiles(second, tile));
  const [from] = nearestFirst(farPoint);
  if (from === undefined) {
    return null;
  }
  const rejoins = nearestFirst(farPoint)
    .filter((tile) => chebyshevDistanceTiles(tile, from) >= fewestTilesBetweenEnds && chebyshevDistanceTiles(tile, from) <= mostTilesBetweenEnds)
    .slice(0, rejoinsTried);
  for (const rejoin of rejoins) {
    const { plan } = routeStretchFor(state, data, { from, through: [farPoint], to: rejoin }, false);
    if (plan.isBuildable && plan.outlook?.kind === 'wakes' && !plan.outlook.isFirstLoop && isWanted(plan)) {
      return plan;
    }
  }
  return null;
}
