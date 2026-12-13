// How the scripted player lays a side loop towards a place, as a human would
// with the drawing tool: a drag from track near the place to a free tile a
// little way from it, the place itself left clear; the game finds the way
// back onto the track (routeCircuitFor). A few drags are tried.

import { gameData } from '../../src/game-data';
import { chebyshevDistanceTiles, everyTrackTile, routeCircuitFor, tileAt, type CircuitPlan, type LoopRailway, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from './playthroughGame';

/** How near the place the side loop's new track must come, and how far from it the drag may end. */
export interface SideLoopReach {
  readonly withinTiles: number;
  readonly dragEndsTilesAway: readonly number[];
  /** Whether the new track must keep off the tiles round the place, not only the place itself. */
  readonly keepsRoundClear: boolean;
}

/** Drag ends and track tiles to start from that the player tries, nearest the track first. */
const dragEndsTried = 6;
const startsTried = 3;

/**
 * The side loop a drag from track near `target` to a free tile a little
 * way from it gives, if it can be laid once paid for, its new track comes
 * within reach of the target and keeps off the target (and, if asked, the
 * tiles round it). Null if no drag the player tries gives one.
 */
export function sideLoopTowards(game: PlaythroughGame, railway: LoopRailway, target: TileCoordinate, reach: SideLoopReach): CircuitPlan | null {
  const trackTiles = everyTrackTile(railway).map((trackTile) => trackTile.tile);
  const nearestTrackFirst = (tiles: readonly TileCoordinate[], to: TileCoordinate) => [...tiles].sort((first, second) => chebyshevDistanceTiles(first, to) - chebyshevDistanceTiles(second, to));
  const dragEnds = reach.dragEndsTilesAway.flatMap((tilesAway) => freeTilesAround(game, trackTiles, target, tilesAway)).slice(0, dragEndsTried);
  for (const dragEnd of dragEnds) {
    for (const from of nearestTrackFirst(trackTiles, dragEnd).slice(0, startsTried)) {
      const { plan } = routeCircuitFor(game.state, gameData, { from, to: dragEnd });
      const newTiles = plan.pieces.map((piece) => piece.tile);
      const isLayable = plan.kind === 'sideLoop' && plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
      const reachesTarget = newTiles.some((tile) => chebyshevDistanceTiles(tile, target) <= reach.withinTiles);
      const clearance = reach.keepsRoundClear ? 1 : 0;
      const clearOfTarget = newTiles.every((tile) => chebyshevDistanceTiles(tile, target) > clearance);
      if (isLayable && reachesTarget && clearOfTarget) {
        return plan;
      }
    }
  }
  return null;
}

/** The free land tiles this many tiles from the target, nearest the track first. */
function freeTilesAround(game: PlaythroughGame, trackTiles: readonly TileCoordinate[], target: TileCoordinate, tilesAway: number): TileCoordinate[] {
  const islandId = game.homeIsland().id;
  const trackKeys = new Set(trackTiles.map((tile) => `${tile.column},${tile.row}`));
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const ring: TileCoordinate[] = [];
  for (let row = target.row - tilesAway; row <= target.row + tilesAway; row += 1) {
    for (let column = target.column - tilesAway; column <= target.column + tilesAway; column += 1) {
      const tile = { column, row };
      const mapTile = tileAt(game.state.map, tile);
      const isFreeLand = mapTile !== null && mapTile.islandId === islandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !trackKeys.has(`${column},${row}`);
      if (isFreeLand && chebyshevDistanceTiles(tile, target) === tilesAway) {
        ring.push(tile);
      }
    }
  }
  return ring.sort((first, second) => distanceToTrack(first) - distanceToTrack(second));
}

/**
 * Where the player means the station serving the target to go: the side
 * loop's tile nearest it. A short side loop has no stretch long enough for
 * a platform, so the station is put on the nearest tile of track where one
 * fits when the time comes (see placeStationStep).
 */
export function stationTileNear(plan: CircuitPlan, target: TileCoordinate): TileCoordinate | null {
  const tiles = plan.pieces.map((piece) => piece.tile);
  return [...tiles].sort((first, second) => chebyshevDistanceTiles(first, target) - chebyshevDistanceTiles(second, target))[0] ?? null;
}
