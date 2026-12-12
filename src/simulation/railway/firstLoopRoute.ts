// The island's first track drawn as a closed loop in one drag: the finger
// goes out, round and back to where it began. The route is found leg by leg
// through the points the finger passed, each leg kept off the tiles of the
// legs before, and the last leg comes back into the starting tile; planTrack
// then lays it as the first loop. Null when the drag is not a round trip or
// no loop can be found through its points, so the caller routes an ordinary
// open line instead.

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading, searchRoute } from '../routing/headingSearch';
import { blockedCell, tileOfIndexIn, trackCell, type RouteGrid } from '../routing/routeGrid';
import type { RouteRequest } from '../routing/routeTypes';
import { chebyshevDistanceTiles } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { freeTileNear } from './trackRouteEnds';
import { trackRouteProblem } from './trackRouteProblem';

/** The finger must come back this close to where it began for the drag to mean a loop. */
const backToStartTiles = 1;
/** Points the finger passed closer than this to the last one kept add nothing to the loop's shape. */
const pointsApartTiles = 3;

export function firstLoopRoute(grid: RouteGrid, request: RouteRequest, settings: RailwaySettings): TileCoordinate[] | null {
  const through = keptPoints(request.from, request.through ?? []);
  const startIndex = freeTileNear(grid, request.from, settings.routeDrawing.snapReachTiles);
  if (startIndex === null || through.length < 2 || chebyshevDistanceTiles(request.from, request.to) > backToStartTiles) {
    return null;
  }
  const cells = new Uint8Array(grid.cells);
  const legGrid: RouteGrid = { ...grid, cells };
  const route: number[] = [startIndex];
  cells[startIndex] = blockedCell;
  const aims = [...through.map((point) => freeTileNear(legGrid, point, settings.routeDrawing.snapReachTiles)), startIndex];
  for (const [aimNumber, aim] of aims.entries()) {
    const isLastLeg = aimNumber === aims.length - 1;
    if (aim === null) {
      return null;
    }
    if (isLastLeg) {
      cells[startIndex] = trackCell;
    }
    const last = route[route.length - 1] ?? startIndex;
    const start = { tileIndex: last, heading: headingInto(route, grid.widthTiles), cost: 0, firstHeadings: null };
    const leg = searchRoute(trackRouteProblem(legGrid, [start], new Map([[aim, null]]), null, settings));
    if (!leg.reachedGoal) {
      return null;
    }
    const newTiles = leg.tileIndices.slice(1);
    newTiles.forEach((index) => {
      cells[index] = blockedCell;
    });
    route.push(...newTiles);
  }
  return route.map((index) => tileOfIndexIn(grid.widthTiles, index));
}

function keptPoints(from: TileCoordinate, through: readonly TileCoordinate[]): TileCoordinate[] {
  const kept: TileCoordinate[] = [];
  for (const point of through) {
    if (chebyshevDistanceTiles(point, kept[kept.length - 1] ?? from) >= pointsApartTiles) {
      kept.push(point);
    }
  }
  return kept;
}

/** The heading the route entered its last tile by (north, east, south, west), or none at its start. */
function headingInto(route: readonly number[], widthTiles: number): number {
  const last = route[route.length - 1];
  const before = route[route.length - 2];
  if (last === undefined || before === undefined) {
    return noHeading;
  }
  const step = last - before;
  return step === -widthTiles ? 0 : step === 1 ? 1 : step === widthTiles ? 2 : 3;
}
