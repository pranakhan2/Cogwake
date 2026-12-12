// routeTrack: the player says where from and where to (and, by the finger's
// path, roughly which way); the game works out the route (docs/GAME_DESIGN.md
// section 8, "Drawing track and roads"). The route goes round buildings and
// tiles promised to other works, bridges water within the span, keeps within
// the gradient, crosses roads square-on as level crossings and joins the
// railway where a junction or a line end can take it. It runs in long
// straights with as few bends as it can.
//
// The answer is always the railway module's own plan (planTrack) of the route
// found, so cost, levels, bridges, lap times and build steps work as for a
// drawn route, and layTrack accepts its routeTiles unchanged. If the target
// cannot be reached, or not paid for, the plan is the longest buildable part
// towards it and `stop` says why it ends there. Only when nothing at all can
// be built is the plan refused, with the railway's own typed reason.

import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import { fingerPullOf } from '../routing/fingerPull';
import { firstRuleBroken } from '../routing/firstRuleBroken';
import { searchRoute } from '../routing/headingSearch';
import type { RouteRequest, RouteStop } from '../routing/routeTypes';
import type { TileCoordinate } from '../world/worldState';
import { describeLayout } from './railwayLayout';
import type { Railway } from './railwayState';
import { islandOfLand, type TrackGround } from './trackGround';
import type { TrackPlan } from './trackPlan';
import { planTrack, type TrackPlanningOptions } from './trackPlanning';
import { firstLoopRoute } from './firstLoopRoute';
import { trackRouteEnds } from './trackRouteEnds';
import { tileOfIndexIn } from '../routing/routeGrid';
import { buildTrackRouteGrid } from './trackRouteGrid';
import { trackRouteProblem } from './trackRouteProblem';
import { affordableStart } from './trackRouteStops';
import { freeCell } from '../routing/routeGrid';
import { isBesideIsland, whyRouteStops } from '../routing/whyRouteStops';

export interface TrackRoute {
  /** The plan of the route offered: buildable unless nothing at all can be built. */
  readonly plan: TrackPlan;
  /** True when the plan goes all the way to the (snapped) target and the island can pay for it. */
  readonly reachesTarget: boolean;
  /** Why the plan stops short, and the tile it was aiming for; null when it does not. */
  readonly stop: RouteStop | null;
}

export function routeTrack(
  ground: TrackGround,
  railways: Readonly<Record<IslandId, Railway>>,
  request: RouteRequest,
  settings: RailwaySettings,
  options: TrackPlanningOptions = {},
): TrackRoute {
  const through = request.through ?? [];
  const islandId = [request.from, ...through, request.to].map((tile) => islandOfLand(ground, tile)).find((island) => island !== null) ?? null;
  if (islandId === null) {
    return { plan: planTrack(ground, railways, [request.from, request.to], settings, options), reachesTarget: false, stop: null };
  }
  const railway = railways[islandId];
  const layout = railway === undefined ? null : describeLayout(railway);
  const grid = buildTrackRouteGrid(ground, layout, islandId);
  const hasNoTrack = layout === null || layout.railway.mainLine.tiles.length === 0;
  const loop = hasNoTrack ? firstLoopRoute(grid, request, settings) : null;
  const loopPlan = loop === null ? null : planTrack(ground, railways, loop, settings, options);
  if (loop !== null && loopPlan?.kind === 'firstLoop' && loopPlan.refusals.every((refusal) => refusal.reason === 'cannotAfford')) {
    return settle(ground, railways, loop, null, settings, options);
  }
  const ends = trackRouteEnds(layout, grid, request.from, through, request.to, settings);
  const pull = fingerPullOf(grid.widthTiles, grid.heightTiles, ends.fingerFrom, ends.fingerThrough, ends.target, settings.routeDrawing);
  const found = searchRoute(trackRouteProblem(grid, ends.starts, ends.goals, pull, settings));
  const routeTiles = found.tileIndices.map((index) => tileOfIndexIn(grid.widthTiles, index));
  const islandAt = (tile: TileCoordinate) => islandOfLand(ground, tile);
  const targetIsElsewhere = islandAt(ends.target) !== islandId && !isBesideIsland(islandAt, ends.target, islandId);
  const stoppedAt = routeTiles[routeTiles.length - 1] ?? request.from;
  const trueCause = () => {
    const bent = searchRoute(trackRouteProblem(grid, ends.starts, ends.goals, pull, settings, true));
    const rules = {
      largestClimbLevels: settings.largestClimbBetweenTrackTilesLevels,
      longestBridgeSpanTiles: settings.longestBridgeSpanTiles,
      mayPassTrack: (before: number | undefined, _track: number, after: number | undefined) => before === undefined || after === undefined,
    };
    return bent.reachedGoal ? firstRuleBroken(grid, bent.tileIndices, rules) : null;
  };
  const whyNot = (): RouteStop => {
    const broken = targetIsElsewhere ? null : trueCause();
    if (broken !== null) {
      return { reason: broken.reason, tile: ends.target, causeTile: tileOfIndexIn(grid.widthTiles, broken.tileIndex) };
    }
    const largestClimbLevels = settings.largestClimbBetweenTrackTilesLevels;
    return { reason: whyRouteStops({ grid, stoppedAt, target: ends.target, targetIsElsewhere, largestClimbLevels, mayPass: (cell) => cell === freeCell }), tile: ends.target };
  };
  const searchStop: RouteStop | null = found.reachedGoal ? ends.cannotJoin : whyNot();
  return settle(ground, railways, routeTiles.length > 0 ? routeTiles : [request.from, request.to], searchStop, settings, options);
}

/** The plan of the route, cut back to what can be built and paid for. */
function settle(
  ground: TrackGround,
  railways: Readonly<Record<IslandId, Railway>>,
  routeTiles: readonly TileCoordinate[],
  stop: RouteStop | null,
  settings: RailwaySettings,
  options: TrackPlanningOptions,
): TrackRoute {
  const plan = planTrack(ground, railways, routeTiles, settings, options);
  const reasons = plan.refusals.map((refusal) => refusal.reason);
  const lastTile = routeTiles[routeTiles.length - 1] ?? { column: 0, row: 0 };
  if (plan.kind === 'closeLoop' && reasons.includes('loopTooShort')) {
    return settle(ground, railways, routeTiles.slice(0, -1), { reason: 'loopTooShort', tile: lastTile }, settings, options);
  }
  if (reasons.length === 1 && reasons[0] === 'cannotAfford' && options.availableResources !== undefined) {
    const affordable = affordableStart(plan, options.availableResources, settings);
    if (affordable !== null) {
      const cutAt = routeTiles[affordable.length] ?? lastTile;
      return { plan: planTrack(ground, railways, affordable, settings, options), reachesTarget: false, stop: { reason: 'cannotAffordMore', tile: cutAt } };
    }
  }
  return { plan, reachesTarget: plan.isBuildable && stop === null, stop };
}
