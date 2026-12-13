// How the scripted player lays a side loop towards a place, as a human would
// with the drawing tool: a drag from track near the place, out to a free
// tile a little way from it (the place itself left clear) and back onto the
// track a few tiles along, so the line wakes as soon as it is built. The
// route helper only joins the tiles the player's finger passes. A few drags
// are tried.

import { gameData } from '../../src/game-data';
import { chebyshevDistanceTiles, everyTrackTile, routeStretchFor, tileAt, type LoopRailway, type RouteRequest, type StretchPlan, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from './playthroughGame';

/** How near the place the side loop's new track must come, and how far from it the drag may end. */
export interface SideLoopReach {
  readonly withinTiles: number;
  readonly dragEndsTilesAway: readonly number[];
  /** Whether the new track must keep off the tiles round the place, not only the place itself. */
  readonly keepsRoundClear: boolean;
}

/** Far points and track tiles to start from and come back to that the player tries, nearest the track first. */
const farPointsTried = 6;
const startsTried = 3;
const rejoinsTried = 3;
/** How far along the track from where it left the player brings the line back. */
const fewestTilesBetweenEnds = 4;
const mostTilesBetweenEnds = 10;

/**
 * The side loop a drag from track near `target`, out round a free tile a
 * little way from it and back onto the track gives, if it can be laid once
 * paid for, wakes, its new track comes within reach of the target and keeps
 * off the target (and, if asked, the tiles round it). Null if no drag the
 * player tries gives one.
 */
export function sideLoopTowards(game: PlaythroughGame, railway: LoopRailway, target: TileCoordinate, reach: SideLoopReach): StretchPlan | null {
  const trackTiles = everyTrackTile(railway).map((trackTile) => trackTile.tile);
  const nearestTrackFirst = (tiles: readonly TileCoordinate[], to: TileCoordinate) => [...tiles].sort((first, second) => chebyshevDistanceTiles(first, to) - chebyshevDistanceTiles(second, to));
  const farPoints = reach.dragEndsTilesAway.flatMap((tilesAway) => freeTilesAround(game, trackTiles, target, tilesAway)).slice(0, farPointsTried);
  for (const farPoint of farPoints) {
    for (const from of nearestTrackFirst(trackTiles, farPoint).slice(0, startsTried)) {
      const fewTilesAlong = (tile: TileCoordinate) => chebyshevDistanceTiles(tile, from) >= fewestTilesBetweenEnds && chebyshevDistanceTiles(tile, from) <= mostTilesBetweenEnds;
      for (const rejoin of nearestTrackFirst(trackTiles.filter(fewTilesAlong), farPoint).slice(0, rejoinsTried)) {
        const plan = layableSideLoop(game, { from, through: [farPoint], to: rejoin });
        if (plan !== null && isNearButClear(plan, target, reach)) {
          return plan;
        }
      }
    }
  }
  return null;
}

/** The line the drag gives, if it is a side loop that wakes and the only thing in the way is paying for it. */
function layableSideLoop(game: PlaythroughGame, drag: RouteRequest): StretchPlan | null {
  const { plan } = routeStretchFor(game.state, gameData, drag);
  const wakesAsSideLoop = plan.outlook?.kind === 'wakes' && !plan.outlook.isFirstLoop;
  const isLayable = wakesAsSideLoop && plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
  return isLayable ? plan : null;
}

function isNearButClear(plan: StretchPlan, target: TileCoordinate, reach: SideLoopReach): boolean {
  const newTiles = plan.newTiles.map((piece) => piece.tile);
  const reachesTarget = newTiles.some((tile) => chebyshevDistanceTiles(tile, target) <= reach.withinTiles);
  const clearance = reach.keepsRoundClear ? 1 : 0;
  return reachesTarget && newTiles.every((tile) => chebyshevDistanceTiles(tile, target) > clearance);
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
export function stationTileNear(plan: StretchPlan, target: TileCoordinate): TileCoordinate | null {
  const tiles = plan.newTiles.map((piece) => piece.tile);
  return [...tiles].sort((first, second) => chebyshevDistanceTiles(first, target) - chebyshevDistanceTiles(second, target))[0] ?? null;
}
