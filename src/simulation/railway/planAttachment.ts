// How a drawn route fits onto the island's railway (docs/GAME_DESIGN.md section 8,
// "One railway per island"):
// - the first track on an island may go anywhere, and may be drawn round
//   into a loop straight away;
// - after that, new track must start from the railway: from an end of the
//   open main line (extending it), from the far end of a branch (extending
//   that), or from a plain straight main-line piece (a new branch);
// - it may end on the railway only to close the loop, joining one end of the
//   main line to the other. Ending anywhere else would make a second loop
//   (or, from an end onto the middle of the line, a loop with a tail).
// A route drawn towards the railway is turned round, and a route that starts
// by running along existing track has that part trimmed off, so the player
// may begin the drag a little way back along the line.

import type { TileCoordinate } from '../world/worldState';
import { hasTrack, mainLineEnds, type RailwayLayout, trackNeighbours } from './railwayLayout';
import { trackPieceAt } from './trackPieces';
import type { TrackPlanKind, TrackRefusal } from './trackPlan';
import { sameTile } from './tileSteps';

export interface RouteAttachment {
  /** The route oriented from the railway outwards, with any run along existing track trimmed. */
  readonly route: TileCoordinate[];
  readonly kind: TrackPlanKind | null;
  readonly startsFrom: TileCoordinate | null;
  readonly joinsOnto: TileCoordinate | null;
  readonly refusals: TrackRefusal[];
}

export function attachRoute(layout: RailwayLayout | null, route: readonly TileCoordinate[]): RouteAttachment {
  if (layout === null || layout.railway.mainLine.tiles.length === 0) {
    const closesOnItself = route.length > 2 && sameTile(route[0], route[route.length - 1]);
    return { route: [...route], kind: closesOnItself ? 'firstLoop' : 'firstTrack', startsFrom: null, joinsOnto: null, refusals: [] };
  }
  const first = route[0];
  const last = route[route.length - 1];
  const drawnTowardsRailway = first !== undefined && last !== undefined && !hasTrack(layout, first) && hasTrack(layout, last);
  const oriented = drawnTowardsRailway ? [...route].reverse() : [...route];
  const trimmed = trimRunAlongTrack(layout, trimRunAlongTrack(layout, oriented).reverse()).reverse();
  const start = trimmed[0];
  const end = trimmed[trimmed.length - 1];
  if (start === undefined || end === undefined || !hasTrack(layout, start)) {
    return unattached(trimmed, { reason: 'notConnectedToRailway', tile: start ?? { column: 0, row: 0 } });
  }
  if (trimmed.length > 1 && hasTrack(layout, end)) {
    return attachBothEnds(layout, trimmed, start, end);
  }
  return attachStart(layout, trimmed, start);
}

function attachStart(layout: RailwayLayout, route: TileCoordinate[], start: TileCoordinate): RouteAttachment {
  const railway = layout.railway;
  const attached = (kind: TrackPlanKind): RouteAttachment => ({ route, kind, startsFrom: start, joinsOnto: null, refusals: [] });
  if (mainLineEnds(railway).some((end) => sameTile(end, start))) {
    return attached('extendMainLine');
  }
  const place = layout.placeByKey.get(`${start.column},${start.row}`);
  if (place?.line === 'branch') {
    const branch = railway.branches[place.branchId];
    const isFarEnd = branch !== undefined && place.index === branch.tiles.length - 1;
    return isFarEnd ? attached('extendBranch') : unattached(route, { reason: 'branchesOnlyFromMainLine', tile: start }, 'newBranch', start);
  }
  const piece = trackPieceAt(layout, start);
  const mayBranch = piece !== null && piece.shape === 'straight' && !piece.isBridge && !piece.hasLevelCrossing && piece.stationId === null;
  return mayBranch ? attached('newBranch') : unattached(route, { reason: 'branchNeedsStraightTrack', tile: start }, 'newBranch', start);
}

function attachBothEnds(
  layout: RailwayLayout,
  route: TileCoordinate[],
  start: TileCoordinate,
  end: TileCoordinate,
): RouteAttachment {
  const ends = mainLineEnds(layout.railway);
  const isEnd = (tile: TileCoordinate) => ends.some((lineEnd) => sameTile(lineEnd, tile));
  if (ends.length === 2 && isEnd(start) && isEnd(end) && !sameTile(start, end)) {
    return { route, kind: 'closeLoop', startsFrom: start, joinsOnto: end, refusals: [] };
  }
  const endPlace = layout.placeByKey.get(`${end.column},${end.row}`);
  const joinsMiddleOfOpenLine = isEnd(start) && endPlace?.line === 'main' && !sameTile(start, end);
  return unattached(route, { reason: joinsMiddleOfOpenLine ? 'joinsMiddleOfLine' : 'wouldMakeSecondLoop', tile: end }, null, start);
}

/** Drops leading tiles while the route runs along existing, joined-up track. */
function trimRunAlongTrack(layout: RailwayLayout, route: readonly TileCoordinate[]): TileCoordinate[] {
  let firstKept = 0;
  while (firstKept + 1 < route.length) {
    const here = route[firstKept];
    const next = route[firstKept + 1];
    const runsAlongTrack =
      here !== undefined &&
      next !== undefined &&
      hasTrack(layout, next) &&
      trackNeighbours(layout, here).some((neighbour) => sameTile(neighbour, next));
    if (!runsAlongTrack) {
      break;
    }
    firstKept += 1;
  }
  return route.slice(firstKept);
}

function unattached(
  route: TileCoordinate[],
  refusal: TrackRefusal,
  kind: TrackPlanKind | null = null,
  startsFrom: TileCoordinate | null = null,
): RouteAttachment {
  return { route, kind, startsFrom, joinsOnto: null, refusals: [refusal] };
}
