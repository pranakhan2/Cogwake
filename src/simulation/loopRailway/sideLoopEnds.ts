// Where a side loop's drawn leg starts and where it aims, after snapping the
// finger's ends to the track (docs/LOOP_RAILWAY.md):
// - it leaves the track at the plain straight piece nearest where the finger
//   went down (aiming at a curve, station, bridge or junction leaves from
//   the nearest piece that can take a junction);
// - a drag drawn from open ground towards the track is turned round, so it
//   is laid from the track outwards; drawn wholly in the open, it leaves the
//   track at the nearest piece and runs through where the finger began;
// - an end on or beside the track rejoins it at the nearest legal piece;
//   otherwise the leg ends where the finger was lifted and the game finds
//   the way back (sideLoopRouting).

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading } from '../routing/headingSearch';
import { indexOfTileIn, type RouteGrid } from '../routing/routeGrid';
import type { RouteRequest } from '../routing/routeTypes';
import { freeTileNear } from '../railway/trackRouteEnds';
import type { TrackRouteGoals, TrackRouteStart } from '../railway/trackRouteProblem';
import { chebyshevDistanceTiles } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { JunctionPlace } from './junctionPlaces';

export interface SideLoopEnds {
  readonly starts: readonly TrackRouteStart[];
  readonly goals: TrackRouteGoals;
  /** Extra cost of rejoining at each goal: the further from the finger, the dearer. */
  readonly goalCosts: ReadonlyMap<number, number> | undefined;
  /** True when the drag ends on or beside the track, which is then where the side loop rejoins. */
  readonly endsOnTrack: boolean;
  /** The tile aimed at, after snapping. */
  readonly target: TileCoordinate;
  /** The finger's points in the order the leg runs. */
  readonly fingerFrom: TileCoordinate;
  readonly fingerThrough: readonly TileCoordinate[];
}

/** A start or end further from the finger costs this much per tile, so the nearest piece that can take a junction wins. */
const snapHandicapPerTile = 3;

export function sideLoopEnds(
  grid: RouteGrid,
  trackTiles: readonly TileCoordinate[],
  places: readonly JunctionPlace[],
  request: RouteRequest,
  settings: RailwaySettings,
): SideLoopEnds {
  const reach = settings.routeDrawing.snapReachTiles;
  const nearTrack = (tile: TileCoordinate) => trackTiles.some((trackTile) => chebyshevDistanceTiles(trackTile, tile) <= reach);
  const through = request.through ?? [];
  const turnRound = !nearTrack(request.from) && nearTrack(request.to);
  const [from, to, points] = turnRound ? [request.to, request.from, [...through].reverse()] : [request.from, request.to, through];
  const startsNearTrack = nearTrack(from);
  const endsOnTrack = startsNearTrack && nearTrack(to);
  const starts = places
    .map((place): TrackRouteStart | null => {
      const tileIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, place.tile);
      return tileIndex === null ? null : { tileIndex, heading: noHeading, cost: handicap(place.tile, from), firstHeadings: place.sideHeadings };
    })
    .filter((start): start is TrackRouteStart => start !== null);
  const fingerThrough = startsNearTrack ? points : [from, ...points];
  if (endsOnTrack) {
    const goals = new Map<number, readonly number[] | null>();
    const goalCosts = new Map<number, number>();
    for (const place of places) {
      const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, place.tile);
      if (index !== null) {
        goals.set(index, place.sideHeadings);
        goalCosts.set(index, handicap(place.tile, to));
      }
    }
    return { starts, goals, goalCosts, endsOnTrack, target: to, fingerFrom: from, fingerThrough };
  }
  const goal = freeTileNear(grid, to, reach) ?? indexOfTileIn(grid.widthTiles, grid.heightTiles, to);
  const target = goal === null ? to : { column: goal % grid.widthTiles, row: Math.floor(goal / grid.widthTiles) };
  return { starts, goals: new Map(goal === null ? [] : [[goal, null]]), goalCosts: undefined, endsOnTrack, target, fingerFrom: from, fingerThrough };
}

function handicap(tile: TileCoordinate, finger: TileCoordinate): number {
  return snapHandicapPerTile * Math.hypot(tile.column - finger.column, tile.row - finger.row);
}
