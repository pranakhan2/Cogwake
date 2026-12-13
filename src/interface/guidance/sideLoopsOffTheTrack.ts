// Side loops the goal card can suggest anywhere along the track, not
// towards one place: a drag from the nearest track out to free ground a
// little way off it, the game finding the way back on (routeCircuitFor).
// Used where the track has no room for a station, and where the shore lies
// too close to the track for a side loop towards it.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, routeCircuitFor, tileAt, type CircuitPlan, type GameState, type TileCoordinate } from '../../simulation';
import { tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';

/** How far from the track the drag ends on free ground, unless the caller asks for farther. */
const nearestDragEndTiles = 3;
const usualFarthestDragEndTiles = 6;
/** Routing a side loop takes a moment: only this many drag ends are tried, nearest `nearTile` first. */
const dragEndsTried = 8;

/**
 * The first side loop that can be laid once paid for and that `isWanted`
 * accepts, dragged out to free ground off the track that `isDragEnd`
 * allows, at most `farthestDragEndTiles` away; null if none of those tried will do.
 */
export function sideLoopOffTheTrack(
  state: GameState,
  data: GameData,
  trackTiles: readonly TileCoordinate[],
  nearTile: TileCoordinate,
  isDragEnd: (tile: TileCoordinate) => boolean,
  isWanted: (plan: CircuitPlan) => boolean,
  farthestDragEndTiles = usualFarthestDragEndTiles,
): CircuitPlan | null {
  if (trackTiles.length === 0) {
    return null;
  }
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const dragEnds = tilesOfIsland(state, homeIslandId)
    .filter((tile) => tileAt(state.map, tile)?.buildingId === null && distanceToTrack(tile) >= nearestDragEndTiles && distanceToTrack(tile) <= farthestDragEndTiles)
    .filter(isDragEnd)
    .sort((first, second) => chebyshevDistanceTiles(first, nearTile) - chebyshevDistanceTiles(second, nearTile))
    .slice(0, dragEndsTried);
  for (const dragEnd of dragEnds) {
    const [from] = [...trackTiles].sort((first, second) => chebyshevDistanceTiles(first, dragEnd) - chebyshevDistanceTiles(second, dragEnd));
    if (from === undefined) {
      continue;
    }
    const { plan } = routeCircuitFor(state, data, { from, to: dragEnd });
    const isLayable = plan.kind === 'sideLoop' && plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
    if (isLayable && isWanted(plan)) {
      return plan;
    }
  }
  return null;
}
