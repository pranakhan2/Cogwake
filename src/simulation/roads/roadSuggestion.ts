// "Would a road help?" for a building's panel: the road that would give the
// building its quickest cart trip to a hub that would serve it (a storehouse,
// or a station a train calls at; a station without trains takes nothing on),
// else, where no such road helps, to any hub; whether that brings it into
// the carts' range or shortens a trip it already has, and the tiles to lay. The route reuses existing road where that is as quick, keeps
// to tiles a road may be laid on (land of the island, no building, no tile
// promised to a job, a climb of at most one level per tile), crosses track
// only as a level crossing (straight over a plain straight piece, at right
// angles, not beside another crossing) and builds no bridges, so planRoad
// accepts it as drawn.

import type { RoadSettings } from '../../game-data/roads';
import { stepFrom, tileKey, type TileEdge } from '../railway/tileSteps';
import type { TrackPiece } from '../railway/trackPieces';
import { trackFinder } from './roadChecks';
import { MinimumPriorityQueue } from '../world/minimumPriorityQueue';
import type { TileCoordinate } from '../world/worldState';
import { isHub, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import { hubsInReach } from './cartService';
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
  const toServingHub = suggestRoadTo(view, ground, place, settings, wouldServe);
  if (toServingHub !== null && (toServingHub.bringsIntoRange || toServingHub.shortensTrip)) {
    return toServingHub;
  }
  // No road to a hub that serves it now helps; a station a train may call at later is the next best thing.
  return suggestRoadTo(view, ground, place, settings, () => true) ?? toServingHub;
}

function suggestRoadTo(view: CartView, ground: RoadGround, place: CartPlace, settings: RoadSettings, isWanted: (hub: CartPlace) => boolean): RoadSuggestion | null {
  const grid = view.grid(place.islandId);
  const route = quickestRoadRoute(grid, ground, trackFinder(ground, place.islandId), place, view.hubs.filter(isWanted), settings);
  if (route === null || route.tiles.length < 3) {
    return null;
  }
  const routeTiles = route.tiles.slice(1, -1);
  const tripSecondsWithRoad = (route.tiles.length - 1) / settings.carts.pace.onRoadTilesPerSecond;
  const tripSecondsNow = hubsInReach(view, place).find((entry) => isWanted(entry.hub))?.tripSeconds ?? null;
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
  trackAt: (tile: TileCoordinate) => TrackPiece | null,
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
  /** The track tile a level crossing passes over on the way to a tile, for tiles reached by crossing. */
  const crossedOnTheWay = new Map<number, number>();
  const queue = new MinimumPriorityQueue<number>();
  queue.add(start, 0);
  for (let index = queue.takeSmallest(); index !== undefined; index = queue.takeSmallest()) {
    const hub = hubByIndex.get(index);
    if (hub !== undefined) {
      return { tiles: tilesBack(grid, previous, crossedOnTheWay, index), hubId: hub.id };
    }
    if (index !== start && grid.cells[index] === 'place') {
      continue;
    }
    const reachOnward = (onward: number, extra: number | null, steps: number, crossed: number | null) => {
      const cost = (costByIndex.get(index) ?? 0) + (extra === null ? Number.POSITIVE_INFINITY : steps * stepSeconds + extra);
      if (cost < (costByIndex.get(onward) ?? Number.POSITIVE_INFINITY)) {
        costByIndex.set(onward, cost);
        previous.set(onward, index);
        if (crossed === null) {
          crossedOnTheWay.delete(onward);
        } else {
          crossedOnTheWay.set(onward, crossed);
        }
        queue.add(onward, cost);
      }
    };
    for (const edge of edges) {
      const neighbour = indexOfTile(grid, stepFrom(tileOfIndex(grid, index), edge));
      if (neighbour === null) {
        continue;
      }
      reachOnward(neighbour, roadStepExtra(grid, ground, index, neighbour, hubByIndex.has(neighbour), settings), 1, null);
      const beyond = levelCrossingBeyond(grid, ground, trackAt, index, neighbour, edge, settings);
      if (beyond !== null) {
        reachOnward(beyond, roadStepExtra(grid, ground, neighbour, beyond, hubByIndex.has(beyond), settings), 2, neighbour);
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

function wouldServe(hub: CartPlace): boolean {
  return hub.role === 'storehouse' || hub.hasTrainService;
}

const edges: readonly TileEdge[] = ['north', 'east', 'south', 'west'];

/**
 * The tile beyond a level crossing: if `trackIndex` is plain straight track
 * running across the step from `from` (no station, bridge or crossing beside
 * it on the same track), not reserved, and the land climbs gently, the
 * index one further on; otherwise null.
 */
function levelCrossingBeyond(
  grid: TravelGrid,
  ground: RoadGround,
  trackAt: (tile: TileCoordinate) => TrackPiece | null,
  from: number,
  trackIndex: number,
  edge: TileEdge,
  settings: RoadSettings,
): number | null {
  const trackTile = tileOfIndex(grid, trackIndex);
  const piece = grid.isTrack[trackIndex] === true && grid.cells[trackIndex] === 'ground' ? trackAt(trackTile) : null;
  const beyond = indexOfTile(grid, stepFrom(trackTile, edge));
  // A building or station is never entered from track, so a crossing cannot start at its door.
  if (piece === null || beyond === null || grid.cells[from] === 'place' || piece.shape !== 'straight' || piece.stationId !== null || piece.isBridge || piece.connectedEdges.includes(edge)) {
    return null;
  }
  // The road laid over the track is new road, and new road may not go on reserved ground.
  if (ground.reservedTileKeys?.has(tileKey(trackTile)) === true) {
    return null;
  }
  const besideAnotherCrossing = piece.connectedEdges.some((along) => grid.cells[indexOfTile(grid, stepFrom(trackTile, along)) ?? -1] === 'road');
  const climb = Math.abs((grid.levels[from] ?? 0) - (grid.levels[trackIndex] ?? 0));
  return besideAnotherCrossing || climb > settings.steepestRoadClimbLevels ? null : beyond;
}

function tilesBack(grid: TravelGrid, previous: ReadonlyMap<number, number>, crossedOnTheWay: ReadonlyMap<number, number>, end: number): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  for (let index: number | undefined = end; index !== undefined; index = previous.get(index)) {
    tiles.push(tileOfIndex(grid, index));
    const crossed = crossedOnTheWay.get(index);
    if (crossed !== undefined) {
      tiles.push(tileOfIndex(grid, crossed));
    }
  }
  return tiles.reverse();
}
