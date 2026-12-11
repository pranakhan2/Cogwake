// Plans a road from a drag, without changing anything: the cleaned route,
// the tiles it adds, its cost and every refusal (see roadChecks for the
// rules). Unlike track, a road may start anywhere, run over existing road,
// branch from it and loop back onto it: road tiles that share an edge join.

import type { ResourceAmounts } from '../../game-data';
import type { RoadSettings } from '../../game-data/roads';
import { addAmounts, shortfallBetween, isNothing } from '../economy/resourceAmounts';
import type { IslandId } from '../entityIds';
import { cleanDrag } from '../railway/dragCleaning';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { checkBridges, checkGradients, checkTiles, checkTrackCrossings, isWaterTile, landIslandOf, routeLevels, trackFinder } from './roadChecks';
import type { RoadGround, RoadPlan, RoadRefusal } from './roadPlan';
import { hasRoad, type RoadNetwork, type RoadTile } from './roadState';

export interface RoadPlanOptions {
  /** What the island can spend; leave out to skip the affordability check. */
  readonly availableResources?: ResourceAmounts;
}

export function planRoad(
  ground: RoadGround,
  roads: RoadNetwork,
  drawnTiles: readonly TileCoordinate[],
  settings: RoadSettings,
  options: RoadPlanOptions = {},
): RoadPlan {
  const route = cleanDrag(drawnTiles, settings.longestDragWiggleTiles);
  const islandId = islandOfRoute(ground, roads, route);
  const found: { index: number; refusal: RoadRefusal }[] = [];
  const refuse = (index: number, refusal: RoadRefusal) => found.push({ index, refusal });
  const isNew = firstVisitsWithoutRoad(roads, route);
  const levels = routeLevels(ground, roads, route);
  checkTiles(ground, route, isNew, islandId, refuse);
  const steepestClimbLevels = checkGradients(route, levels, settings, refuse);
  const bridges = checkBridges(ground, route, levels, isNew, islandId, settings, refuse);
  const levelCrossings = checkTrackCrossings(roads, route, isNew, trackFinder(ground, islandId), refuse);
  const newTiles: RoadTile[] = route
    .map((tile, index) => ({ tile, index }))
    .filter(({ index }) => isNew[index] === true)
    .map(({ tile, index }) => ({ tile, islandId: islandId ?? '', level: levels[index] ?? 0, isBridge: isWaterTile(ground, tile) }));
  const cost = roadCostOf(newTiles, settings);
  const refusals: RoadRefusal[] = found.sort((first, second) => first.index - second.index).map((entry) => entry.refusal);
  if (route.length === 0) {
    refusals.unshift({ reason: 'dragTooShort' });
  } else if (newTiles.length === 0 && refusals.length === 0) {
    refusals.push({ reason: 'nothingNew' });
  }
  const missing = options.availableResources === undefined ? {} : shortfallBetween(options.availableResources, cost);
  if (!isNothing(missing)) {
    refusals.push({ reason: 'cannotAfford', missingResources: missing });
  }
  return {
    islandId,
    routeTiles: route,
    newTiles,
    lengthTiles: route.length,
    cost,
    steepestClimbLevels,
    bridges,
    levelCrossings,
    refusals,
    isBuildable: refusals.length === 0,
  };
}

export function roadCostOf(tiles: readonly RoadTile[], settings: RoadSettings): ResourceAmounts {
  return tiles.reduce<ResourceAmounts>(
    (total, road) => addAmounts(total, road.isBridge ? settings.roadBridgeCostPerTile : settings.roadCostPerTile),
    {},
  );
}

/** The island of the route's first land tile (or of the first existing road on it). */
function islandOfRoute(ground: RoadGround, roads: RoadNetwork, route: readonly TileCoordinate[]): IslandId | null {
  for (const tile of route) {
    const island = roads.tilesByKey[tileKey(tile)]?.islandId ?? landIslandOf(ground, tile);
    if (island !== null) {
      return island;
    }
  }
  return null;
}

/** True at each route index whose tile has no road yet and was not visited earlier in the route. */
function firstVisitsWithoutRoad(roads: RoadNetwork, route: readonly TileCoordinate[]): boolean[] {
  const seen = new Set<string>();
  return route.map((tile) => {
    const key = tileKey(tile);
    const isNew = !seen.has(key) && !hasRoad(roads, tile);
    seen.add(key);
    return isNew;
  });
}
