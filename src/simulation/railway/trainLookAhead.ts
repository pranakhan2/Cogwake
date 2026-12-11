// How far a running train may move this tick, and why no further. It looks a
// few tiles down its route and stops short of whichever comes first:
// - the end of the line (a buffer stop);
// - the next station it calls at (it stops with its front at the platform's centre);
// - the train ahead: it keeps minimumGapTiles of clear track between its
//   front and any tile another train touches;
// - back from a branch, the main line, until there is a gap to rejoin into
//   (the junction and the tile before it, upstream, are clear);
// - approaching a junction where a train is waiting to come off the branch,
//   it gives way, stopping one gap short so the waiting train can rejoin.
// A train already past the point where it would stop for either junction
// rule carries on; only the one-train-per-tile rule can stop it then, so the
// two rules never hold each other up.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { type RailwayLayout, upstreamMainNeighbour } from './railwayLayout';
import type { Branch, Train, TrainHoldReason } from './railwayState';
import { branchSuitsTrain, nextTileFrom } from './routeChoice';
import type { TrackOccupancy } from './trainPlacement';
import { positionTolerance } from './trainTrail';
import { sameTile, tileKey } from './tileSteps';

export type MoveLimitReason = TrainHoldReason | 'station' | 'bufferStop' | 'none';

export interface MovePlan {
  /** The tile the front is heading into, then the tiles after it. */
  readonly routeTiles: readonly TileCoordinate[];
  /** The farthest the front may move, in tiles. */
  readonly limitTiles: number;
  readonly limitReason: MoveLimitReason;
}

export interface LookAheadContext {
  readonly layout: RailwayLayout;
  readonly settings: RailwaySettings;
  readonly occupancy: TrackOccupancy;
  /** False while the main line lacks the room branch trips need (see railwayCapacity). */
  readonly branchesInService: boolean;
}

export function planMove(context: LookAheadContext, train: Train, lookAheadTiles: number): MovePlan {
  const railway = context.layout.railway;
  const trail = train.trail;
  const progress = trail.frontProgressTiles;
  const routeTiles = routeAhead(context, train, lookAheadTiles);
  let limitTiles = Number.POSITIVE_INFINITY;
  let limitReason: MoveLimitReason = 'none';
  const limitTo = (tiles: number, reason: MoveLimitReason) => {
    if (tiles < limitTiles) {
      limitTiles = tiles;
      limitReason = reason;
    }
  };
  const gap = context.settings.trains.minimumGapTiles;
  const reachesBufferStop = routeTiles.length <= lookAheadTiles;
  if (reachesBufferStop) {
    const endTile = routeTiles[routeTiles.length - 1] ?? trail.tiles[0] ?? { column: 0, row: 0 };
    const onMainLine = context.layout.placeByKey.get(tileKey(endTile))?.line === 'main';
    const endStation = context.layout.stationByKey.get(tileKey(endTile));
    const endTiles = routeTiles.length - progress;
    const callsAtBranchEnd =
      !onMainLine && endTiles > positionTolerance && endStation !== undefined && !train.overrides.skippedStationIds.includes(endStation.id);
    // A station on a branch's end tile is called at (the station limit below), not merely stopped at.
    if (!callsAtBranchEnd) {
      limitTo(endTiles, onMainLine ? 'endOfLine' : 'bufferStop');
    }
  }
  routeTiles.forEach((tile, index) => {
    const station = context.layout.stationByKey.get(tileKey(tile));
    const tilesToCentre = index + 1 - progress;
    if (station !== undefined && tilesToCentre > positionTolerance && !train.overrides.skippedStationIds.includes(station.id)) {
      limitTo(tilesToCentre, 'station');
    }
    const occupant = context.occupancy.get(tileKey(tile));
    if (occupant !== undefined && occupant !== train.id) {
      limitTo(index + 0.5 - progress - gap, 'trainAhead');
    }
  });
  routeTiles.forEach((tile, index) => {
    const cameFrom = routeTiles[index - 1] ?? trail.tiles[1];
    const branch = context.layout.branchByJunctionKey.get(tileKey(tile));
    const holdTiles = index + 0.5 - progress - gap;
    if (branch === undefined || cameFrom === undefined || holdTiles <= -positionTolerance) {
      return;
    }
    const comesOffBranch = sameTile(cameFrom, branch.tiles[0]?.tile);
    if (comesOffBranch && !mayRejoinMainLine(context, train, branch)) {
      limitTo(holdTiles, 'joiningMainLine');
    } else if (!comesOffBranch && someoneWaitsToRejoin(railway.trains, train, branch)) {
      limitTo(holdTiles, 'givingWayAtJunction');
    }
  });
  return { routeTiles, limitTiles: Math.max(0, limitTiles), limitReason };
}

/** The tiles the train will run over next: where its front is heading, then onwards by the routing rules. */
function routeAhead(context: LookAheadContext, train: Train, lookAheadTiles: number): TileCoordinate[] {
  const route: TileCoordinate[] = [train.trail.tiles[0] ?? { column: 0, row: 0 }];
  let previous: TileCoordinate | undefined = train.trail.tiles[1];
  while (route.length <= lookAheadTiles) {
    const current = route[route.length - 1] ?? route[0];
    if (current === undefined) {
      break;
    }
    const next = nextTileFrom(context.layout, current, previous ?? null, context.layout.railway.mainLineDirection, (branch) =>
      wouldTakeBranch(context, train, branch),
    );
    if (next === null) {
      break;
    }
    previous = current;
    route.push(next);
  }
  return route;
}

/**
 * The branch rule: a train runs up a branch if it serves branches, the branch
 * suits it (room for the whole train, a station it calls at), branches are
 * in service, and no other train is on or bound for the branch.
 */
export function wouldTakeBranch(context: LookAheadContext, train: Train, branch: Branch): boolean {
  const trainLength = (train.wagons.length + 1) * context.settings.trains.carSpacingTiles;
  return (
    context.branchesInService &&
    train.overrides.servesBranches &&
    branchSuitsTrain(context.layout, branch, trainLength, train.overrides.skippedStationIds) &&
    isBranchFree(context, train, branch)
  );
}

function isBranchFree(context: LookAheadContext, train: Train, branch: Branch): boolean {
  const claimedByAnother = Object.values(context.layout.railway.trains).some(
    (other) => other.id !== train.id && other.branchTrip?.branchId === branch.id,
  );
  const touchedByAnother = branch.tiles.some((trackTile) => {
    const occupant = context.occupancy.get(tileKey(trackTile.tile));
    return occupant !== undefined && occupant !== train.id;
  });
  return !claimedByAnother && !touchedByAnother;
}

/** A train back from a branch may rejoin when the junction and the main-line tile before it are clear. */
function mayRejoinMainLine(context: LookAheadContext, train: Train, branch: Branch): boolean {
  const railway = context.layout.railway;
  const junctionPlace = context.layout.placeByKey.get(tileKey(branch.junctionTile));
  const upstream = junctionPlace?.line === 'main' ? upstreamMainNeighbour(railway, junctionPlace.index) : null;
  const isClear = (tile: TileCoordinate | null) => {
    const occupant = tile === null ? undefined : context.occupancy.get(tileKey(tile));
    return occupant === undefined || occupant === train.id;
  };
  return isClear(branch.junctionTile) && isClear(upstream);
}

function someoneWaitsToRejoin(trains: Readonly<Record<string, Train>>, train: Train, branch: Branch): boolean {
  return Object.values(trains).some(
    (other) => other.id !== train.id && other.branchTrip?.branchId === branch.id && other.holdReason === 'joiningMainLine',
  );
}
