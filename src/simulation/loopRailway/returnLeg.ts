// The way back the game finds to close a circuit: from the end of the leg
// the player drew to the start of the first loop, or to a place where a side
// loop may rejoin the track. It never runs back along the drawn tiles, nor
// right beside them, and it makes a round-ish circuit rather than two lines
// side by side:
// - when the drawn leg already curves well round (it bulges from the line
//   between its ends by half the wanted width or more), the way back is
//   simply the cheapest one that keeps a tile clear of it;
// - otherwise the way back passes a far point on the other side of that
//   line, so the circuit is about as wide as a third of its length, and
//   wide enough to be no shorter than the shortest circuit allowed (beyond
//   the end of a drag too short for that, so it makes a square).
// If nothing else works the far point is tried on the other side, then the
// way back may run beside the drawn leg.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { noHeading, type SearchResult } from '../routing/headingSearch';
import { indexOfTileIn, type RouteGrid } from '../routing/routeGrid';
import type { TrackRouteGoals } from '../railway/trackRouteProblem';
import { freeTileNear } from '../railway/trackRouteEnds';
import { tilesAround, withTilesBlocked } from './circuitRouteGrid';
import { headingBetween } from './routeTiles';
import { searchLeg } from './legSearch';
import { drawnLegShape, farPointOf, type DrawnLegShape } from './drawnLegShape';

export interface ReturnLegRequest {
  /** The island with existing track on it; the drawn tiles are not yet track. */
  readonly grid: RouteGrid;
  /** The drawn leg's tiles in travel order; the way back starts from the last. */
  readonly drawn: readonly number[];
  readonly goals: TrackRouteGoals;
  readonly goalCosts?: ReadonlyMap<number, number> | undefined;
  /** First steps allowed from the drawn end (straight on through a station there); null for any. */
  readonly firstHeadings: readonly number[] | null;
  /** The side of the drawn leg to go round when it is straight: +1 or −1 (see drawnLegShape). */
  readonly preferredSide: number;
  /** Whether the whole circuit, drawn leg and way back, is long enough. */
  readonly isLongEnough: (wayBack: readonly number[]) => boolean;
  readonly settings: LoopRailwaySettings;
}

export interface ReturnLeg {
  /** Tiles after the drawn end, up to and including the tile it rejoins. */
  readonly tileIndices: readonly number[];
  readonly isLongEnough: boolean;
}

/** Tiles at each end of a leg that a following leg may pass right beside, where the two must meet. */
const tilesMetAtEachEnd = 2;
/** How many times the far point is moved further out when the circuit comes out too short. */
const widerAttempts = 2;

export function findReturnLeg(request: ReturnLegRequest): ReturnLeg | null {
  const shape = drawnLegShape(request.grid, request.drawn, request.settings);
  let fallback: ReturnLeg | null = null;
  for (const attempt of attemptsFor(shape, request.preferredSide)) {
    const wayBack = attempt === null ? directWayBack(request, true) : wayBackPast(request, shape, attempt.side, attempt.offsetTiles);
    if (wayBack !== null) {
      const leg = { tileIndices: wayBack, isLongEnough: request.isLongEnough(wayBack) };
      if (leg.isLongEnough) {
        return leg;
      }
      fallback = fallback ?? leg;
    }
  }
  const besideIt = directWayBack(request, false);
  return fallback ?? (besideIt === null ? null : { tileIndices: besideIt, isLongEnough: request.isLongEnough(besideIt) });
}

interface FarPointAttempt {
  readonly side: number;
  readonly offsetTiles: number;
}

/** null stands for the direct way back. */
function attemptsFor(shape: DrawnLegShape, preferredSide: number): (FarPointAttempt | null)[] {
  if (shape.bulgeTiles * 2 >= shape.wantedWidthTiles) {
    return [null];
  }
  const side = shape.bulgeSide === 0 ? preferredSide : -shape.bulgeSide;
  const firstOffset = Math.max(1, shape.wantedWidthTiles - shape.bulgeTiles);
  const wider = Array.from({ length: widerAttempts + 1 }, (_unused, step) => ({ side, offsetTiles: firstOffset + step }));
  return [...wider, { side: -side, offsetTiles: firstOffset }, null];
}

function directWayBack(request: ReturnLegRequest, keepsApart: boolean): number[] | null {
  const { drawn } = request;
  const keepOff = keepsApart ? [...drawn, ...tilesAround(request.grid, interiorOf(drawn))] : drawn;
  const found = searchLeg({ ...legBase(request), grid: withTilesBlocked(request.grid, keepOff), starts: [startOf(request)], goals: request.goals });
  return found.reachedGoal ? found.tileIndices.slice(1) : null;
}

/** The way back by a far point beside the middle of the drawn leg. */
function wayBackPast(request: ReturnLegRequest, shape: DrawnLegShape, side: number, offsetTiles: number): number[] | null {
  const { grid, drawn } = request;
  const farTile = farPointOf(shape, side, offsetTiles);
  const keepOffDrawn = [...drawn, ...tilesAround(grid, interiorOf(drawn))];
  const firstGrid = withTilesBlocked(grid, keepOffDrawn);
  const farIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, farTile) === null ? null : freeTileNear(firstGrid, farTile, 1);
  if (farIndex === null) {
    return null;
  }
  const out: SearchResult = searchLeg({ ...legBase(request), grid: firstGrid, starts: [startOf(request)], goals: new Map([[farIndex, null]]) });
  if (!out.reachedGoal) {
    return null;
  }
  const outTiles = out.tileIndices.slice(1);
  const keepOffBoth = [...keepOffDrawn, ...outTiles.slice(0, -1), ...tilesAround(grid, outTiles.slice(0, -tilesMetAtEachEnd))];
  const heading = headingBetween(grid.widthTiles, out.tileIndices[out.tileIndices.length - 2], farIndex);
  const back = searchLeg({
    ...legBase(request),
    grid: withTilesBlocked(grid, keepOffBoth.filter((index) => index !== farIndex)),
    starts: [{ tileIndex: farIndex, heading, cost: 0, firstHeadings: null }],
    goals: request.goals,
  });
  return back.reachedGoal ? [...outTiles, ...back.tileIndices.slice(1)] : null;
}

function legBase(request: ReturnLegRequest) {
  return { pull: null, settings: request.settings.track, goalCosts: request.goalCosts, onlyToGoal: true };
}

function startOf(request: ReturnLegRequest) {
  const { drawn, grid } = request;
  const end = drawn[drawn.length - 1] ?? 0;
  const heading = drawn.length < 2 ? noHeading : headingBetween(grid.widthTiles, drawn[drawn.length - 2], end);
  return { tileIndex: end, heading, cost: 0, firstHeadings: request.firstHeadings };
}

/** The drawn tiles the way back keeps clear of: all but those near either end, where it must meet the track. */
function interiorOf(drawn: readonly number[]): number[] {
  return drawn.slice(tilesMetAtEachEnd, Math.max(tilesMetAtEachEnd, drawn.length - tilesMetAtEachEnd));
}
