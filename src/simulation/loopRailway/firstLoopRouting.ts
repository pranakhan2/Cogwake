// routeFirstLoop: the island's first track is always a closed loop. If the
// drag goes out, round and comes back near where it began, the loop follows
// it through the points the finger passed (the hand-drawn railway's
// firstLoopRoute, reused). Otherwise the drag is followed out as the player
// steered it, and the game finds the way back to the start by a different
// path (returnLeg) that keeps the loop round-ish and long enough. Trains
// run round it clockwise as seen on the map: the game chooses.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { firstLoopRoute } from '../railway/firstLoopRoute';
import { freeTileNear } from '../railway/trackRouteEnds';
import { islandOfLand, type TrackGround } from '../railway/trackGround';
import { tileKey } from '../railway/tileSteps';
import { fingerPullOf } from '../routing/fingerPull';
import { noHeading } from '../routing/headingSearch';
import { indexOfTileIn, tileOfIndexIn, type RouteGrid } from '../routing/routeGrid';
import type { RouteRequest } from '../routing/routeTypes';
import { isBesideIsland } from '../routing/whyRouteStops';
import type { TileCoordinate } from '../world/worldState';
import type { CircuitRoute, CircuitStop } from './circuitPlan';
import type { CircuitPlanningOptions, CircuitRouteInput } from './circuitPlanning';
import { buildCircuitRouteGrid, withTrackAt } from './circuitRouteGrid';
import { settleCircuit, smallerCircuitShares } from './circuitSettling';
import { searchLeg, type LegRequest } from './legSearch';
import { whyLegStops } from './legStops';
import type { LoopRailway } from './loopRailwayState';
import { findReturnLeg } from './returnLeg';
import { tilesOfIndices } from './routeTiles';
import { refusedRoute } from './refusedRoute';

export function routeFirstLoop(ground: TrackGround, railway: LoopRailway, request: RouteRequest, settings: LoopRailwaySettings, options: CircuitPlanningOptions = {}): CircuitRoute {
  const grid = buildCircuitRouteGrid(ground, {}, railway.islandId);
  const settle = (input: CircuitRouteInput, stop: CircuitStop | null, smallerCircuits: () => Iterable<CircuitRouteInput> = () => []) =>
    settleCircuit({ ground, railway, input, stop, settings, options, smallerCircuits });
  const closed = firstLoopRoute(grid, request, settings.track);
  if (closed !== null) {
    return settle({ kind: 'firstLoop', routeTiles: clockwise(closed.slice(0, -1)), returnLegTileKeys: new Set() }, null);
  }
  const reach = settings.track.routeDrawing.snapReachTiles;
  const startIndex = freeTileNear(grid, request.from, reach);
  if (startIndex === null) {
    return refusedRoute('firstLoop', [request.from, request.to], { reason: 'blocked', tile: request.from });
  }
  const goalIndex = freeTileNear(grid, request.to, reach) ?? indexOfTileIn(grid.widthTiles, grid.heightTiles, request.to) ?? startIndex;
  const target = tileOfIndexIn(grid.widthTiles, goalIndex);
  const pull = fingerPullOf(grid.widthTiles, grid.heightTiles, request.from, request.through ?? [], target, settings.track.routeDrawing);
  const leg: LegRequest = { grid, starts: [{ tileIndex: startIndex, heading: noHeading, cost: 0, firstHeadings: null }], goals: new Map([[goalIndex, null]]), pull, settings: settings.track };
  const outward = searchLeg(leg);
  const drawn = outward.tileIndices;
  const stoppedAt = tileOfIndexIn(grid.widthTiles, drawn[drawn.length - 1] ?? startIndex);
  const islandAt = (tile: TileCoordinate) => islandOfLand(ground, tile);
  const targetIsElsewhere = islandAt(request.to) !== railway.islandId && !isBesideIsland(islandAt, request.to, railway.islandId);
  const legStop = outward.reachedGoal ? null : whyLegStops(leg, stoppedAt, target, targetIsElsewhere, settings.track);
  if (drawn.length < 2) {
    return refusedRoute('firstLoop', [request.from, request.to], legStop ?? { reason: 'blocked', tile: target });
  }
  const loopFrom = (drawnPart: readonly number[]) => closeLoop(grid, drawnPart, settings);
  const whole = loopFrom(drawn);
  const smallerCircuits = function* () {
    for (const share of smallerCircuitShares) {
      const smaller = loopFrom(drawn.slice(0, Math.max(2, Math.round(drawn.length * share))));
      if (smaller !== null) {
        yield smaller;
      }
    }
  };
  if (whole !== null) {
    return settle(whole, legStop, smallerCircuits);
  }
  const [partial] = smallerCircuits();
  const noWayBack: CircuitStop = { reason: 'noWayBack', tile: stoppedAt };
  return partial === undefined ? refusedRoute('firstLoop', tilesOfIndices(grid.widthTiles, drawn), noWayBack) : settle(partial, noWayBack);
}

/** For converting an old open line: the loop made of its tiles, in order, and a way back to its start. */
export function closeFirstLoopFromTiles(ground: TrackGround, railway: LoopRailway, lineTiles: readonly TileCoordinate[], settings: LoopRailwaySettings): CircuitRouteInput | null {
  const grid = buildCircuitRouteGrid(ground, {}, railway.islandId);
  return closeLoop(grid, lineTiles.map((tile) => tile.row * grid.widthTiles + tile.column), settings);
}

/** The loop made of the drawn tiles and the way back to their start, or null if there is no way back. */
function closeLoop(grid: RouteGrid, drawn: readonly number[], settings: LoopRailwaySettings): CircuitRouteInput | null {
  const start = drawn[0];
  if (start === undefined) {
    return null;
  }
  const wayBack = findReturnLeg({
    grid: withTrackAt(grid, start),
    drawn,
    goals: new Map([[start, null]]),
    firstHeadings: null,
    preferredSide: 1,
    isLongEnough: (back) => drawn.length + back.length - 1 >= settings.circuits.shortestFirstLoopTiles,
    settings,
  });
  if (wayBack === null) {
    return null;
  }
  const returnTiles = tilesOfIndices(grid.widthTiles, wayBack.tileIndices.slice(0, -1));
  const ring = [...tilesOfIndices(grid.widthTiles, drawn), ...returnTiles];
  return { kind: 'firstLoop', routeTiles: clockwise(ring), returnLegTileKeys: new Set(returnTiles.map(tileKey)) };
}

/** The ring of tiles ordered so trains run clockwise as seen on the map (rows run down the screen). */
export function clockwise(ring: readonly TileCoordinate[]): TileCoordinate[] {
  let twiceSignedArea = 0;
  ring.forEach((tile, index) => {
    const next = ring[(index + 1) % ring.length] ?? tile;
    twiceSignedArea += tile.column * next.row - next.column * tile.row;
  });
  return twiceSignedArea >= 0 ? [...ring] : [...ring].reverse();
}
