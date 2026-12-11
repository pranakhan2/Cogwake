// "Would a road help?" for a building's panel: the road that would give the
// building its quickest cart trip to any storehouse or station, whether that
// brings it into the carts' range or shortens a trip it already has, and the
// tiles to lay. The route reuses existing road where that is as quick, keeps
// to tiles a road may be laid on (land of the island, no building, no
// track, no tile promised to a job, a climb of at most one level per tile)
// and builds no bridges, so planRoad accepts it as drawn.

import type { RoadSettings } from '../../game-data/roads';
import { tileKey } from '../railway/tileSteps';
import { MinimumPriorityQueue } from '../transport/minimumPriorityQueue';
import type { TileCoordinate } from '../world/worldState';
import { isHub, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import { servingHubOf } from './cartQueries';
import type { RoadGround } from './roadPlan';
import { indexOfTile, tileOfIndex, type TravelGrid } from './travelGrid';

export interface RoadSuggestion {
  readonly hubId: string;
  /** The road from the tile beside the building to the tile beside the hub, existing road included: ready for planRoad. */
  readonly routeTiles: readonly TileCoordinate[];
  readonly newRoadTiles: readonly TileCoordinate[];
  /** The trip now to the quickest hub in range, or null if the building is not served. */
  readonly tripSecondsNow: number | null;
  readonly tripSecondsWithRoad: number;
  readonly bringsIntoRange: boolean;
  readonly shortensTrip: boolean;
}

/** A tiny extra cost per new road tile, so the search reuses existing road when it is just as quick. */
const newRoadTilePreferenceSeconds = 0.01;
/** A road must save at least this much on a trip to be worth suggesting. */
const worthwhileSavingSeconds = 0.5;

export function suggestRoad(view: CartView, ground: RoadGround, place: CartPlace, settings: RoadSettings): RoadSuggestion | null {
  const grid = view.grid(place.islandId);
  const route = quickestRoadRoute(grid, ground, place, view.hubs, settings);
  if (route === null || route.tiles.length < 3) {
    return null;
  }
  const routeTiles = route.tiles.slice(1, -1);
  const tripSecondsWithRoad = (route.tiles.length - 1) / settings.carts.pace.onRoadTilesPerSecond;
  const tripSecondsNow = servingHubOf(view, place)?.tripSeconds ?? null;
  const bringsIntoRange = tripSecondsNow === null && tripSecondsWithRoad <= settings.carts.rangeSeconds;
  const shortensTrip = tripSecondsNow !== null && tripSecondsWithRoad < tripSecondsNow - worthwhileSavingSeconds;
  return {
    hubId: route.hubId,
    routeTiles,
    newRoadTiles: routeTiles.filter((tile) => grid.cells[indexOfTile(grid, tile) ?? -1] !== 'road'),
    tripSecondsNow,
    tripSecondsWithRoad,
    bringsIntoRange,
    shortensTrip,
  };
}

function quickestRoadRoute(
  grid: TravelGrid,
  ground: RoadGround,
  place: CartPlace,
  hubs: readonly CartPlace[],
  settings: RoadSettings,
): { tiles: TileCoordinate[]; hubId: string } | null {
  const start = indexOfTile(grid, place.tile);
  const hubByIndex = new Map(hubs.filter((hub) => isHub(hub) && hub.id !== place.id && hub.islandId === place.islandId).map((hub) => [indexOfTile(grid, hub.tile) ?? -1, hub]));
  if (start === null) {
    return null;
  }
  const stepSeconds = 1 / settings.carts.pace.onRoadTilesPerSecond;
  const costByIndex = new Map<number, number>([[start, 0]]);
  const previous = new Map<number, number>();
  const queue = new MinimumPriorityQueue<number>();
  queue.add(start, 0);
  for (let index = queue.takeSmallest(); index !== undefined; index = queue.takeSmallest()) {
    const hub = hubByIndex.get(index);
    if (hub !== undefined) {
      return { tiles: tilesBack(grid, previous, index), hubId: hub.id };
    }
    if (index !== start && grid.cells[index] === 'place') {
      continue;
    }
    for (const neighbour of edgeNeighbourIndices(grid, index)) {
      const extra = roadStepExtra(grid, ground, index, neighbour, hubByIndex.has(neighbour), settings);
      const cost = (costByIndex.get(index) ?? 0) + (extra === null ? Number.POSITIVE_INFINITY : stepSeconds + extra);
      if (cost < (costByIndex.get(neighbour) ?? Number.POSITIVE_INFINITY)) {
        costByIndex.set(neighbour, cost);
        previous.set(neighbour, index);
        queue.add(neighbour, cost);
      }
    }
  }
  return null;
}

/** Extra seconds for stepping onto a tile on the suggested road (0 on existing road), or null if no road may go there. */
function roadStepExtra(grid: TravelGrid, ground: RoadGround, from: number, to: number, isHubTile: boolean, settings: RoadSettings): number | null {
  const cell = grid.cells[to];
  const besidePlaceIsTrack = (isHubTile && grid.isTrack[from] === true) || (grid.cells[from] === 'place' && grid.isTrack[to] === true);
  const climb = Math.abs((grid.levels[from] ?? 0) - (grid.levels[to] ?? 0));
  if (climb > settings.steepestRoadClimbLevels || besidePlaceIsTrack) {
    return null;
  }
  if (isHubTile || cell === 'road') {
    return 0;
  }
  if (cell !== 'ground' || grid.isTrack[to] === true || ground.reservedTileKeys?.has(tileKey(tileOfIndex(grid, to))) === true) {
    return null;
  }
  return newRoadTilePreferenceSeconds;
}

function edgeNeighbourIndices(grid: TravelGrid, index: number): number[] {
  const tile = tileOfIndex(grid, index);
  return [
    { column: tile.column, row: tile.row - 1 },
    { column: tile.column + 1, row: tile.row },
    { column: tile.column, row: tile.row + 1 },
    { column: tile.column - 1, row: tile.row },
  ]
    .map((neighbour) => indexOfTile(grid, neighbour))
    .filter((neighbour): neighbour is number => neighbour !== null);
}

function tilesBack(grid: TravelGrid, previous: ReadonlyMap<number, number>, end: number): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  for (let index: number | undefined = end; index !== undefined; index = previous.get(index)) {
    tiles.push(tileOfIndex(grid, index));
  }
  return tiles.reverse();
}
