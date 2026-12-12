// The drag that closes the home loop: the planned closing stretch while it
// still fits the railway as built, or else a fresh route over free land from
// one end of the main line to the other, keeping a tile off the existing
// track where it can (track beside track hems in stations). Every route is
// checked with the rules' own preview before it is suggested.

import type { GameData } from '../../game-data';
import { allTrackTiles, previewTrack, tileAt, type GameState, type Railway, type TileCoordinate } from '../../simulation';
import { sameTile, tileKeyOf } from './buildingSites';
import type { HomeLoopPlan } from './homeLoopPlan';

/** Extra cost of a step that runs right beside existing track, in tiles. */
const besideTrackCost = 3;
/** Ends of the line within this many steps of the route's ends may be run beside. */
const freeStepsAtEachEnd = 2;
const longestRouteTiles = 160;

const fourSteps = [
  { column: 1, row: 0 },
  { column: -1, row: 0 },
  { column: 0, row: 1 },
  { column: 0, row: -1 },
] as const;

/** The drag that would close the loop, or null when none can be found (or the loop is closed already). */
export function closingRouteFor(state: GameState, data: GameData, railway: Railway, plan: HomeLoopPlan | null): readonly TileCoordinate[] | null {
  const tiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const first = tiles[0];
  const last = tiles[tiles.length - 1];
  if (railway.mainLine.isLoop || first === undefined || last === undefined || tiles.length < 2) {
    return null;
  }
  const planned = plan === null ? null : plannedStretchJoining(plan, first, last);
  if (planned !== null && isBuildableButForCost(state, data, planned)) {
    return planned;
  }
  const searched = freeRouteBetween(state, railway, last, first);
  return searched !== null && isBuildableButForCost(state, data, searched) ? searched : null;
}

/** The planned closing stretch, if it runs between the two ends of the line as built. */
function plannedStretchJoining(plan: HomeLoopPlan, first: TileCoordinate, last: TileCoordinate): readonly TileCoordinate[] | null {
  const stretch = plan.closingStretch;
  const start = stretch[0];
  const end = stretch[stretch.length - 1];
  if (start === undefined || end === undefined) {
    return null;
  }
  const joinsEnds = (sameTile(start, last) && sameTile(end, first)) || (sameTile(start, first) && sameTile(end, last));
  return joinsEnds ? stretch : null;
}

export function isBuildableButForCost(state: GameState, data: GameData, drag: readonly TileCoordinate[]): boolean {
  const { plan } = previewTrack(state, data, drag);
  return plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
}

/** The cheapest way over free, climbable land from one end to the other, with steps beside track costing extra. */
function freeRouteBetween(state: GameState, railway: Railway, from: TileCoordinate, to: TileCoordinate): TileCoordinate[] | null {
  const trackKeys = new Set(allTrackTiles(railway).map((trackTile) => tileKeyOf(trackTile.tile)));
  const roadKeys = new Set(Object.values(state.roads.tilesByKey).map((road) => tileKeyOf(road.tile)));
  const level = (tile: TileCoordinate) => state.heights.levels[tile.row * state.heights.widthTiles + tile.column] ?? 0;
  const isFree = (tile: TileCoordinate) => {
    const mapTile = tileAt(state.map, tile);
    const key = tileKeyOf(tile);
    return mapTile !== null && mapTile.islandId === railway.islandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !trackKeys.has(key) && !roadKeys.has(key);
  };
  const isBesideTrack = (tile: TileCoordinate) =>
    fourSteps.some((step) => trackKeys.has(tileKeyOf({ column: tile.column + step.column, row: tile.row + step.row })));
  const nearAnEnd = (tile: TileCoordinate) =>
    Math.abs(tile.column - from.column) + Math.abs(tile.row - from.row) <= freeStepsAtEachEnd ||
    Math.abs(tile.column - to.column) + Math.abs(tile.row - to.row) <= freeStepsAtEachEnd;

  const costs = new Map<string, number>([[tileKeyOf(from), 0]]);
  const cameFrom = new Map<string, TileCoordinate>();
  const buckets: TileCoordinate[][] = [[from]];
  for (let cost = 0; cost < buckets.length && cost <= longestRouteTiles * besideTrackCost; cost += 1) {
    for (const tile of buckets[cost] ?? []) {
      if ((costs.get(tileKeyOf(tile)) ?? Number.POSITIVE_INFINITY) < cost) {
        continue;
      }
      for (const step of fourSteps) {
        const neighbour = { column: tile.column + step.column, row: tile.row + step.row };
        if (Math.abs(level(neighbour) - level(tile)) > 1) {
          continue;
        }
        if (sameTile(neighbour, to)) {
          if (!sameTile(tile, from)) {
            cameFrom.set(tileKeyOf(neighbour), tile);
            return routeTo(to, cameFrom);
          }
          continue;
        }
        if (!isFree(neighbour)) {
          continue;
        }
        const stepCost = isBesideTrack(neighbour) && !nearAnEnd(neighbour) ? besideTrackCost : 1;
        const neighbourCost = cost + stepCost;
        if (neighbourCost < (costs.get(tileKeyOf(neighbour)) ?? Number.POSITIVE_INFINITY)) {
          costs.set(tileKeyOf(neighbour), neighbourCost);
          cameFrom.set(tileKeyOf(neighbour), tile);
          (buckets[neighbourCost] ??= []).push(neighbour);
        }
      }
    }
  }
  return null;
}

function routeTo(end: TileCoordinate, cameFrom: ReadonlyMap<string, TileCoordinate>): TileCoordinate[] {
  const route = [end];
  for (let at = cameFrom.get(tileKeyOf(end)); at !== undefined; at = cameFrom.get(tileKeyOf(at))) {
    route.unshift(at);
  }
  return route;
}
