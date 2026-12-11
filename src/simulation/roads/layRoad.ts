// Laying a planned road, and the order integration builds it in.
//
// layRoad plans the route again against the current state (so a stale
// preview can never lay something no longer allowed), adds the new tiles,
// counts the change in the network's revision, and marks each track tile it
// crosses as a level crossing through the railway's own setLevelCrossing.
//
// roadBuildSteps splits a plan into building steps, one tile each, from the
// end nearest existing road: a bridge with its far bank is one step, and so
// is a level crossing with the tile beyond it. Each step carries a route that
// layRoad accepts on its own once the steps before it are built.

import type { ResourceAmounts } from '../../game-data';
import type { RoadSettings } from '../../game-data/roads';
import { setLevelCrossing } from '../railway/levelCrossings';
import { tileKey } from '../railway/tileSteps';
import { chebyshevDistanceTiles } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { RoadGround, RoadPlan } from './roadPlan';
import { planRoad, type RoadPlanOptions } from './roadPlanning';
import type { RoadNetwork } from './roadState';

export type LayRoadResult =
  | { readonly laid: true; readonly plan: RoadPlan; readonly cost: ResourceAmounts }
  | { readonly laid: false; readonly plan: RoadPlan };

export function layRoad(
  ground: RoadGround,
  roads: RoadNetwork,
  routeTiles: readonly TileCoordinate[],
  settings: RoadSettings,
  options: RoadPlanOptions = {},
): LayRoadResult {
  const plan = planRoad(ground, roads, routeTiles, settings, options);
  if (!plan.isBuildable || plan.islandId === null) {
    return { laid: false, plan };
  }
  for (const road of plan.newTiles) {
    roads.tilesByKey[tileKey(road.tile)] = road;
  }
  roads.revision += 1;
  const railway = ground.railways[plan.islandId];
  for (const crossing of plan.levelCrossings) {
    if (railway !== undefined) {
      setLevelCrossing(railway, crossing, true);
    }
  }
  return { laid: true, plan, cost: plan.cost };
}

export interface RoadBuildStep {
  /** The new road tiles this step lays. */
  readonly tiles: readonly TileCoordinate[];
  /** A route for layRoad: the tile already built before this step (if any), then the step's tiles. */
  readonly routeTiles: readonly TileCoordinate[];
  readonly buildSeconds: number;
}

export function roadBuildSteps(plan: RoadPlan, roads: RoadNetwork, settings: RoadSettings): RoadBuildStep[] {
  const route = startNearestExistingRoad(plan.routeTiles, roads);
  const newByKey = new Map(plan.newTiles.map((road) => [tileKey(road.tile), road]));
  const crossingKeys = new Set(plan.levelCrossings.map(tileKey));
  const steps: RoadBuildStep[] = [];
  let pending: TileCoordinate[] = [];
  let pendingSeconds = 0;
  let beforePending: TileCoordinate | null = null;
  route.forEach((tile, index) => {
    const road = newByKey.get(tileKey(tile));
    newByKey.delete(tileKey(tile));
    if (road !== undefined) {
      if (pending.length === 0) {
        beforePending = route[index - 1] ?? null;
      }
      pending.push(tile);
      pendingSeconds += road.isBridge ? settings.roadBridgeBuildSecondsPerTile : settings.roadBuildSecondsPerTile;
    }
    const mustCarryOn = road !== undefined && (road.isBridge || crossingKeys.has(tileKey(tile))) && index < route.length - 1;
    if (pending.length > 0 && !mustCarryOn) {
      // A bridge or crossing that ends on existing road needs that road in its route, as its far side.
      const farSide = road === undefined ? [tile] : [];
      const before = beforePending === null ? [] : [beforePending];
      steps.push({ tiles: pending, routeTiles: [...before, ...pending, ...farSide], buildSeconds: pendingSeconds });
      pending = [];
      pendingSeconds = 0;
    }
  });
  return steps;
}

/** The route the way round that starts from the end nearer existing road. */
function startNearestExistingRoad(route: readonly TileCoordinate[], roads: RoadNetwork): readonly TileCoordinate[] {
  const existing = Object.values(roads.tilesByKey).map((road) => road.tile);
  const first = route[0];
  const last = route[route.length - 1];
  if (existing.length === 0 || first === undefined || last === undefined) {
    return route;
  }
  const nearestTo = (tile: TileCoordinate) => Math.min(...existing.map((other) => chebyshevDistanceTiles(other, tile)));
  return nearestTo(last) < nearestTo(first) ? [...route].reverse() : route;
}
