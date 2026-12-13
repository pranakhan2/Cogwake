// How the scripted player lays a side loop towards a place, as a human would
// with the drawing tool: a drag from the track nearest the place to a free
// tile a little way from it, the place itself left clear; the game finds the
// way back onto the track (routeCircuitFor).

import { gameData } from '../../src/game-data';
import { chebyshevDistanceTiles, everyTrackTile, routeCircuitFor, tileAt, type CircuitPlan, type LoopRailway, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from './playthroughGame';

/** How near the place the side loop's new track must come, and how far from it the drag ends. */
export interface SideLoopReach {
  readonly withinTiles: number;
  readonly dragEndsTilesAway: number;
}

/**
 * The side loop a drag from the nearest track to a free tile near `target`
 * gives, if it can be laid once paid for, its new track comes within reach
 * of the target and keeps off the target and the tiles round it. Null if
 * there is none.
 */
export function sideLoopTowards(game: PlaythroughGame, railway: LoopRailway, target: TileCoordinate, reach: SideLoopReach): CircuitPlan | null {
  const trackTiles = everyTrackTile(railway).map((trackTile) => trackTile.tile);
  const dragEnd = freeTileNear(game, trackTiles, target, reach.dragEndsTilesAway);
  const [from] = [...trackTiles].sort((first, second) => chebyshevDistanceTiles(first, target) - chebyshevDistanceTiles(second, target));
  if (dragEnd === null || from === undefined) {
    return null;
  }
  const { plan } = routeCircuitFor(game.state, gameData, { from, to: dragEnd });
  const newTiles = plan.pieces.map((piece) => piece.tile);
  const isLayable = plan.kind === 'sideLoop' && plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
  const reachesTarget = newTiles.some((tile) => chebyshevDistanceTiles(tile, target) <= reach.withinTiles);
  const clearOfTarget = newTiles.every((tile) => chebyshevDistanceTiles(tile, target) > 1);
  return isLayable && reachesTarget && clearOfTarget ? plan : null;
}

/** The free land tile this many tiles from the target nearest the track. */
function freeTileNear(game: PlaythroughGame, trackTiles: readonly TileCoordinate[], target: TileCoordinate, tilesAway: number): TileCoordinate | null {
  const islandId = game.homeIsland().id;
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const ring: TileCoordinate[] = [];
  for (let row = target.row - tilesAway; row <= target.row + tilesAway; row += 1) {
    for (let column = target.column - tilesAway; column <= target.column + tilesAway; column += 1) {
      const tile = { column, row };
      const mapTile = tileAt(game.state.map, tile);
      const isFreeLand = mapTile !== null && mapTile.islandId === islandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null;
      if (isFreeLand && chebyshevDistanceTiles(tile, target) === tilesAway) {
        ring.push(tile);
      }
    }
  }
  return ring.sort((first, second) => distanceToTrack(first) - distanceToTrack(second))[0] ?? null;
}

/**
 * Where the station on a side loop goes: the new tile nearest the target
 * that runs straight through, between neighbours that do too, so the
 * platform stands on plain straight track.
 */
export function stationTileOnSideLoop(plan: CircuitPlan, target: TileCoordinate): TileCoordinate | null {
  const tiles = plan.pieces.map((piece) => piece.tile);
  const runsStraight = (index: number) => {
    const before = tiles[index - 1];
    const after = tiles[index + 1];
    return before !== undefined && after !== undefined && (before.column === after.column || before.row === after.row);
  };
  const candidates = tiles.filter((_tile, index) => runsStraight(index - 1) && runsStraight(index) && runsStraight(index + 1));
  return candidates.sort((first, second) => chebyshevDistanceTiles(first, target) - chebyshevDistanceTiles(second, target))[0] ?? null;
}
