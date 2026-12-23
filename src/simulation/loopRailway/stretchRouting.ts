// routeStretch: the one entry point while the player drags track. The track
// follows the finger's own trail: the points it passed are joined one to the
// next by the hand-drawn railway's route search (railway/trackRouteProblem),
// which only bridges small gaps, crosses roads square-on and keeps slopes
// gentle; each leg keeps off the tiles of the legs before, so the line never
// crosses itself. The game never adds a way back or a shortcut the finger
// did not take.
//
// The ends snap to track near the finger:
// - it starts from an open end of dormant track, from track in service (a
//   plain straight piece that can take a junction, if one is near), or from
//   open ground;
// - it ends on an open end of dormant track, on track in service, on its
//   own first tile when the finger comes back round to it, or else in open
//   ground where the finger is.
// When the island cannot pay for it all, the stretch is cut back to what it
// can pay for, and says so.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { covers } from '../economy/resourceAmounts';
import { allTileEdges, oppositeEdge, tileKey } from '../railway/tileSteps';
import { freeTileNear } from '../railway/trackRouteGrid';
import { islandOfLand, type TrackGround } from '../railway/trackGround';
import type { TrackRouteGoals, TrackRouteStart } from '../railway/trackRouteProblem';
import { fingerPullOf } from '../routing/fingerPull';
import { noHeading } from '../routing/headingSearch';
import { blockedCell, freeCell, headingOf, indexOfTileIn, tileOfIndexIn, trackCell, type RouteGrid } from '../routing/routeGrid';
import type { RouteRequest, RouteStop } from '../routing/routeTypes';
import { isBesideIsland } from '../routing/whyRouteStops';
import { chebyshevDistanceTiles } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { buildTrackLineGrid } from './trackLineGrid';
import { isOpenEnd } from './dormantLines';
import { junctionPlacesOf, type JunctionPlace } from './junctionPlaces';
import { searchLeg, type LegRequest } from './legSearch';
import { whyLegStops } from './legStops';
import type { DormantTrackTile, LoopRailway } from './loopRailwayState';
import { headingBetween, tilesOfIndices } from './routeTiles';
import type { StretchPlan, StretchRoute } from './stretchPlan';
import { costOfTrackTiles, planStretch, type StretchPlanningOptions } from './stretchPlanning';
import { networkOf } from './trackNetwork';
import { wagonCountsOf } from './trainCapacity';

/** Points the finger passed closer than this to the last one kept add nothing to the line's shape. */
const pointsApartTiles = 3;
/**
 * A line may not end on track in service this near where it began: a finger
 * only just off its start has not drawn a way round yet. An open end is
 * joined however near it is, or a line left a tile or two short could never
 * be finished.
 */
const fewestTilesBetweenEnds = 3;
/** A start or end further from the finger costs this much per tile, so the nearest place wins. */
const snapHandicapPerTile = 3;

/** What every drag over the same ground and railway reads: reading the whole map takes longer than routing one drag. */
export interface StretchGround {
  readonly grid: RouteGrid;
  readonly junctionPlaces: readonly JunctionPlace[];
  /** The legs already found through each run of points, by where they began: one drag out may be tried with several ways back. */
  readonly legsFound: Map<string, PassedLegs>;
}

/** The line as far as the last point the finger passed. */
interface PassedLegs {
  readonly route: readonly number[];
  /** The grid with the route so far blocked, so that the line never crosses itself. */
  readonly legGrid: RouteGrid;
  /** Where the next leg may start. */
  readonly legStarts: readonly TrackRouteStart[];
}

/** Good until the ground or the railway changes. */
export function stretchGroundOf(ground: TrackGround, railway: LoopRailway, settings: LoopRailwaySettings): StretchGround {
  return {
    grid: buildTrackLineGrid(ground, [...Object.values(railway.track), ...Object.values(railway.dormantTrack)], railway.islandId),
    junctionPlaces: junctionPlacesOf(networkOf(railway), Object.values(railway.stations), settings, wagonCountsOf(railway)),
    legsFound: new Map(),
  };
}

export function routeStretch(
  ground: TrackGround,
  railway: LoopRailway,
  request: RouteRequest,
  settings: LoopRailwaySettings,
  options: StretchPlanningOptions = {},
  stretchGround: StretchGround = stretchGroundOf(ground, railway, settings),
): StretchRoute {
  const { grid } = stretchGround;
  const reach = settings.track.routeDrawing.snapReachTiles;
  const starts = startsNear(stretchGround, railway, request.from, settings);
  if (starts.length === 0) {
    return { plan: planStretch(ground, railway, [request.from], settings, options), stop: { reason: 'blocked', tile: request.from }, reachesTarget: false };
  }
  const points = keptPoints(request.from, request.through ?? []);
  const passed = legsThroughPoints(stretchGround, starts, request.from, points, settings);
  const legGrid: RouteGrid = { ...grid, cells: new Uint8Array(passed.legGrid.cells) };
  const route = [...passed.route];
  const { legStarts } = passed;
  const startIndex = route[0] ?? legStarts[0]?.tileIndex ?? 0;
  // Until a leg is laid the line may still begin on any of the starts near the finger.
  const possibleStarts = route.length > 0 ? [startIndex] : legStarts.map((start) => start.tileIndex);
  const ends = endsNear(stretchGround, legGrid, railway, request.to, startIndex, possibleStarts, points.length, settings);
  // Points kept shape the line as legs; only a drag too short to keep any is pulled along its trail.
  const pull = points.length > 0 ? null : fingerPullOf(grid.widthTiles, grid.heightTiles, request.from, request.through ?? [], ends.target, settings.track.routeDrawing);
  const lastLeg: LegRequest = { grid: ends.grid, starts: legStarts, goals: ends.goals, goalCosts: ends.goalCosts, pull, settings: settings.track };
  const leg = searchLeg(lastLeg);
  appendLeg(route, leg.tileIndices, legGrid);
  const lineTiles = tilesOfIndices(grid.widthTiles, route);
  const stoppedAt = lineTiles[lineTiles.length - 1] ?? request.from;
  const islandAt = (tile: TileCoordinate) => islandOfLand(ground, tile);
  const targetIsElsewhere = islandAt(request.to) !== railway.islandId && !isBesideIsland(islandAt, request.to, railway.islandId);
  const legStop = leg.reachedGoal || chebyshevDistanceTiles(stoppedAt, ends.target) <= reach ? null : whyLegStops(lastLeg, stoppedAt, ends.target, targetIsElsewhere, settings.track);
  return affordablePart(ground, railway, lineTiles, legStop, settings, options);
}

/** Legs through the points the finger passed, each from where the last ended. */
function legsThroughPoints({ grid, legsFound }: StretchGround, starts: readonly TrackRouteStart[], from: TileCoordinate, points: readonly TileCoordinate[], settings: LoopRailwaySettings): PassedLegs {
  const key = [from, ...points].map(tileKey).join(' ');
  const found = legsFound.get(key);
  if (found !== undefined) {
    return found;
  }
  const legGrid: RouteGrid = { ...grid, cells: new Uint8Array(grid.cells) };
  const route: number[] = [];
  let legStarts = starts;
  for (const point of points) {
    const aim = indexOfTileIn(grid.widthTiles, grid.heightTiles, point);
    if (aim === null || legGrid.cells[aim] !== freeCell) {
      continue;
    }
    const leg = searchLeg({ grid: legGrid, starts: legStarts, goals: new Map([[aim, null]]), pull: null, settings: settings.track });
    if (leg.tileIndices.length < 2) {
      continue;
    }
    appendLeg(route, leg.tileIndices, legGrid);
    legStarts = [continuingFrom(route, grid.widthTiles)];
  }
  const passed = { route, legGrid, legStarts };
  legsFound.set(key, passed);
  return passed;
}

/** The stretch as far as the island can pay for it, saying so when it is cut back. */
function affordablePart(ground: TrackGround, railway: LoopRailway, lineTiles: readonly TileCoordinate[], stop: RouteStop | null, settings: LoopRailwaySettings, options: StretchPlanningOptions): StretchRoute {
  const plan = planStretch(ground, railway, lineTiles, settings, options);
  const onlyTooDear = plan.refusals.length === 1 && plan.refusals[0]?.reason === 'cannotAfford';
  if (!onlyTooDear || options.availableResources === undefined) {
    return { plan, stop, reachesTarget: plan.isBuildable && stop === null };
  }
  const available = options.availableResources;
  const affordableCount = plan.newTiles.findIndex((_tile, index) => !covers(available, costOfTrackTiles(plan.newTiles.slice(0, index + 1), settings)));
  const firstNewIndex = plan.startsOn === null ? 0 : 1;
  const cutBack: StretchPlan = affordableCount <= 0 ? plan : planStretch(ground, railway, lineTiles.slice(0, firstNewIndex + affordableCount), settings, options);
  const cutAt = cutBack.lineTiles[cutBack.lineTiles.length - 1] ?? lineTiles[0] ?? { column: 0, row: 0 };
  return { plan: cutBack, stop: { reason: 'cannotAffordMore', tile: cutAt, wholeCost: plan.cost }, reachesTarget: false };
}

/** Where the line may start near the finger: an open end of dormant track, track in service, or open ground. */
function startsNear(stretchGround: StretchGround, railway: LoopRailway, finger: TileCoordinate, settings: LoopRailwaySettings): TrackRouteStart[] {
  const { grid } = stretchGround;
  const reach = settings.track.routeDrawing.snapReachTiles;
  const indexOf = (tile: TileCoordinate) => indexOfTileIn(grid.widthTiles, grid.heightTiles, tile);
  const nearestEnd = nearestOpenEnd(railway, finger, reach);
  if (nearestEnd !== null) {
    const tileIndex = indexOf(nearestEnd.tile);
    const onlyLink = nearestEnd.links[0];
    const heading = onlyLink === undefined ? noHeading : headingOf(oppositeEdge(onlyLink));
    return tileIndex === null ? [] : [{ tileIndex, heading, cost: 0, firstHeadings: freeHeadingsOf(nearestEnd) }];
  }
  const inService = trackInServiceNear(stretchGround, railway, finger, settings);
  if (inService.length > 0) {
    return inService.map((place) => ({ tileIndex: place.tileIndex, heading: noHeading, cost: place.cost, firstHeadings: place.headings }));
  }
  const open = freeTileNear(grid, finger, reach);
  return open === null ? [] : [{ tileIndex: open, heading: noHeading, cost: 0, firstHeadings: null }];
}

interface Ends {
  readonly grid: RouteGrid;
  readonly goals: TrackRouteGoals;
  readonly goalCosts: ReadonlyMap<number, number> | undefined;
  readonly target: TileCoordinate;
}

/** Where the line may end near the finger: track near it (or its own start, come back round to), else the open ground under it. */
function endsNear(
  stretchGround: StretchGround,
  legGrid: RouteGrid,
  railway: LoopRailway,
  finger: TileCoordinate,
  startIndex: number,
  possibleStarts: readonly number[],
  pointsPassed: number,
  settings: LoopRailwaySettings,
): Ends {
  const { grid } = stretchGround;
  const reach = settings.track.routeDrawing.snapReachTiles;
  const goals = new Map<number, readonly number[] | null>();
  const goalCosts = new Map<number, number>();
  const startTile = tileOfIndexIn(grid.widthTiles, startIndex);
  const addGoal = (tileIndex: number, headings: readonly number[] | null, cost: number, fewestTilesFromStart: number) => {
    const tile = tileOfIndexIn(grid.widthTiles, tileIndex);
    const isFarEnoughFromStart = possibleStarts.every((start) => chebyshevDistanceTiles(tile, tileOfIndexIn(grid.widthTiles, start)) >= fewestTilesFromStart);
    if (isFarEnoughFromStart && cost < (goalCosts.get(tileIndex) ?? Number.POSITIVE_INFINITY)) {
      goals.set(tileIndex, headings);
      goalCosts.set(tileIndex, cost);
    }
  };
  for (const end of openEndsNear(railway, finger, reach)) {
    const tileIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, end.tile);
    if (tileIndex !== null) {
      addGoal(tileIndex, freeHeadingsOf(end).map(arrivalThrough), handicap(end.tile, finger), 1);
    }
  }
  trackInServiceNear(stretchGround, railway, finger, settings).forEach((place) => addGoal(place.tileIndex, place.headings, place.cost, fewestTilesBetweenEnds));
  const startIsNew = grid.cells[startIndex] !== trackCell;
  const comesBackRound = startIsNew && pointsPassed >= 2 && chebyshevDistanceTiles(startTile, finger) <= reach;
  if (comesBackRound) {
    // The start becomes a goal the last leg may arrive at, closing the line on itself.
    const cells = new Uint8Array(legGrid.cells);
    cells[startIndex] = trackCell;
    return { grid: { ...legGrid, cells }, goals: new Map([[startIndex, null]]), goalCosts: undefined, target: startTile };
  }
  if (goals.size > 0) {
    return { grid: legGrid, goals, goalCosts, target: finger };
  }
  const open = freeTileNear(legGrid, finger, reach) ?? indexOfTileIn(grid.widthTiles, grid.heightTiles, finger);
  const target = open === null ? finger : tileOfIndexIn(grid.widthTiles, open);
  return { grid: legGrid, goals: new Map(open === null ? [] : [[open, null]]), goalCosts: undefined, target };
}

/** Track in service within reach of the finger: the places a junction may go, or failing those any piece, nearest first by cost. */
function trackInServiceNear({ grid, junctionPlaces }: StretchGround, railway: LoopRailway, finger: TileCoordinate, settings: LoopRailwaySettings): { tileIndex: number; headings: readonly number[] | null; cost: number }[] {
  const reach = settings.track.routeDrawing.snapReachTiles;
  const near = (tile: TileCoordinate) => chebyshevDistanceTiles(tile, finger) <= reach;
  const toEntry = (tile: TileCoordinate, headings: readonly number[] | null) => {
    const tileIndex = indexOfTileIn(grid.widthTiles, grid.heightTiles, tile);
    return tileIndex === null ? [] : [{ tileIndex, headings, cost: handicap(tile, finger) }];
  };
  const places = junctionPlaces.filter((place) => near(place.tile));
  if (places.length > 0) {
    return places.flatMap((place) => toEntry(place.tile, place.sideHeadings));
  }
  return networkOf(railway).tiles.filter((trackTile) => near(trackTile.tile)).flatMap((trackTile) => toEntry(trackTile.tile, null));
}

function nearestOpenEnd(railway: LoopRailway, finger: TileCoordinate, reach: number): DormantTrackTile | null {
  return openEndsNear(railway, finger, reach).sort((first, second) => handicap(first.tile, finger) - handicap(second.tile, finger))[0] ?? null;
}

function openEndsNear(railway: LoopRailway, finger: TileCoordinate, reach: number): DormantTrackTile[] {
  return Object.values(railway.dormantTrack).filter((trackTile) => isOpenEnd(trackTile) && chebyshevDistanceTiles(trackTile.tile, finger) <= reach);
}

/** The headings new track may leave a dormant tile by: across the edges its rails do not use. */
function freeHeadingsOf(trackTile: DormantTrackTile): number[] {
  return allTileEdges.filter((edge) => !trackTile.links.includes(edge)).map(headingOf);
}

/** Leaving a tile across an edge is the reverse of arriving through it. */
function arrivalThrough(leavingHeading: number): number {
  return headingOf(oppositeEdge(allTileEdges[leavingHeading] ?? 'north'));
}

function handicap(tile: TileCoordinate, finger: TileCoordinate): number {
  return snapHandicapPerTile * Math.hypot(tile.column - finger.column, tile.row - finger.row);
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

/** Adds a leg's tiles after the route's last (which the leg starts on) and keeps later legs off them. */
function appendLeg(route: number[], legTiles: readonly number[], legGrid: RouteGrid): void {
  const added = route.length === 0 ? legTiles : legTiles.slice(1);
  route.push(...added);
  for (const index of added) {
    if (legGrid.cells[index] !== trackCell) {
      legGrid.cells[index] = blockedCell;
    }
  }
}

/** The start of the next leg: the route's last tile, heading on the way it came. */
function continuingFrom(route: readonly number[], widthTiles: number): TrackRouteStart {
  const last = route[route.length - 1] ?? 0;
  return { tileIndex: last, heading: headingBetween(widthTiles, route[route.length - 2], last), cost: 0, firstHeadings: null };
}
