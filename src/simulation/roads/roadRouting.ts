// routeRoad: the player says where from and where to (and, by the finger's
// path, roughly which way); the game works out the road (docs/GAME_DESIGN.md
// section 8, "Drawing track and roads"). The road goes round buildings and
// tiles promised to other works, follows existing road where that is as
// good, crosses track as a level crossing where one may go, bridges narrow
// water, and keeps within the climb. A road drawn to a building or station
// ends at its door.
//
// The answer is the roads module's own plan (planRoad) of the road found, so
// layRoad accepts its routeTiles unchanged. If the target cannot be reached,
// or not paid for, the plan is the longest buildable part towards it and
// `stop` says why it ends there. Only when nothing at all can be built is the
// plan refused, with planRoad's own typed reason.

import type { RoadSettings } from '../../game-data/roads';
import type { IslandId } from '../entityIds';
import { fingerPullOf } from '../routing/fingerPull';
import { searchRoute } from '../routing/headingSearch';
import { firstRuleBroken, type RouteRules } from '../routing/firstRuleBroken';
import { freeCell, roadAlongColumn, roadAlongRow, roadCell, tileOfIndexIn } from '../routing/routeGrid';
import type { RouteRequest, RouteStop } from '../routing/routeTypes';
import { isBesideIsland, whyRouteStops } from '../routing/whyRouteStops';
import type { TileCoordinate } from '../world/worldState';
import type { RoadGround, RoadPlan } from './roadPlan';
import { planRoad, type RoadPlanOptions } from './roadPlanning';
import { buildRoadRouteGrid, type RoadRouteGrid } from './roadRouteGrid';
import { roadRouteEnds } from './roadRouteEnds';
import { roadRouteProblem } from './roadRouteProblem';
import type { RoadNetwork } from './roadState';

export interface RoadRoute {
  /** The plan of the road offered: buildable unless nothing at all can be built. */
  readonly plan: RoadPlan;
  /** True when the plan goes all the way to the target (or its door) and the island can pay for it. */
  readonly reachesTarget: boolean;
  /** Why the plan stops short, and the tile it was aiming for; null when it does not. */
  readonly stop: RouteStop | null;
}

export function routeRoad(ground: RoadGround, roads: RoadNetwork, request: RouteRequest, settings: RoadSettings, options: RoadPlanOptions = {}): RoadRoute {
  const through = request.through ?? [];
  const islandAt = (tile: TileCoordinate): IslandId | null => islandOfTile(ground, tile);
  const islandId = [request.from, ...through, request.to].map(islandAt).find((island) => island !== null) ?? null;
  if (islandId === null) {
    return { plan: planRoad(ground, roads, [request.from, request.to], settings, options), reachesTarget: false, stop: null };
  }
  const grid = buildRoadRouteGrid(ground, roads, islandId);
  const ends = roadRouteEnds(grid, request.from, request.to, settings.routeDrawing);
  const pull = fingerPullOf(grid.widthTiles, grid.heightTiles, request.from, through, ends.target, settings.routeDrawing);
  const found = searchRoute(roadRouteProblem(grid, ends.starts, ends.goals, pull, settings));
  const routeTiles = found.tileIndices.map((index) => tileOfIndexIn(grid.widthTiles, index));
  const stoppedAt = routeTiles[routeTiles.length - 1] ?? request.from;
  const targetIsElsewhere = islandAt(ends.target) !== islandId && !isBesideIsland(islandAt, ends.target, islandId);
  const whyNot = (): RouteStop => {
    const bent = targetIsElsewhere ? null : searchRoute(roadRouteProblem(grid, ends.starts, ends.goals, pull, settings, true));
    const broken = bent?.reachedGoal === true ? firstRuleBroken(grid, bent.tileIndices, roadRules(grid, settings)) : null;
    if (broken !== null) {
      return { reason: broken.reason, tile: ends.target, causeTile: tileOfIndexIn(grid.widthTiles, broken.tileIndex) };
    }
    const mayPass = (cell: number) => cell === freeCell || cell === roadCell;
    return { reason: whyRouteStops({ grid, stoppedAt, target: ends.target, targetIsElsewhere, largestClimbLevels: settings.steepestRoadClimbLevels, mayPass }), tile: ends.target };
  };
  const stop: RouteStop | null = found.reachedGoal ? null : whyNot();
  return settle(ground, roads, grid, routeTiles.length > 0 ? routeTiles : [request.from, request.to], stop, settings, options);
}

/** The plan of the road, cut back to what can be paid for. */
function settle(
  ground: RoadGround,
  roads: RoadNetwork,
  grid: RoadRouteGrid,
  routeTiles: readonly TileCoordinate[],
  stop: RouteStop | null,
  settings: RoadSettings,
  options: RoadPlanOptions,
): RoadRoute {
  const plan = planRoad(ground, roads, routeTiles, settings, options);
  const onlyCannotAfford = plan.refusals.length === 1 && plan.refusals[0]?.reason === 'cannotAfford';
  if (!onlyCannotAfford) {
    return { plan, reachesTarget: plan.isBuildable && stop === null, stop };
  }
  for (let length = routeTiles.length - 1; length >= 1; length -= 1) {
    const lastTile = routeTiles[length - 1];
    if (lastTile === undefined || !endsOnPlainLand(grid, lastTile)) {
      continue;
    }
    const shorter = planRoad(ground, roads, routeTiles.slice(0, length), settings, options);
    if (shorter.isBuildable) {
      return { plan: shorter, reachesTarget: false, stop: { reason: 'cannotAffordMore', tile: routeTiles[length] ?? lastTile, wholeCost: plan.cost } };
    }
  }
  return { plan, reachesTarget: false, stop };
}

/** The road rules the bent search is judged by: a road passes track only at a level crossing, square over crossable track onto land. */
function roadRules(grid: RoadRouteGrid, settings: RoadSettings): RouteRules {
  const mayPassTrack = (before: number | undefined, track: number, after: number | undefined) => {
    if (before === undefined || after === undefined || !endsOnPlainLand(grid, tileOfIndexIn(grid.widthTiles, after))) {
      return false;
    }
    const roadAlongTheRow = Math.abs(track - before) === 1;
    return grid.trackRuns[track] === (roadAlongTheRow ? roadAlongColumn : roadAlongRow);
  };
  return { largestClimbLevels: settings.steepestRoadClimbLevels, longestBridgeSpanTiles: settings.longestRoadBridgeSpanTiles, mayPassTrack };
}

/** A shortened road must not end part-way over a bridge or on the rails of a crossing. */
function endsOnPlainLand(grid: RoadRouteGrid, tile: TileCoordinate): boolean {
  const cell = grid.cells[tile.row * grid.widthTiles + tile.column];
  return cell === freeCell || cell === roadCell;
}

function islandOfTile(ground: RoadGround, tile: TileCoordinate): IslandId | null {
  const mapTile = ground.map.tiles[tile.row * ground.map.widthTiles + tile.column];
  const isInside = tile.column >= 0 && tile.row >= 0 && tile.column < ground.map.widthTiles && tile.row < ground.map.heightTiles;
  return isInside && mapTile !== undefined && mapTile.terrain !== 'ocean' ? mapTile.islandId : null;
}
