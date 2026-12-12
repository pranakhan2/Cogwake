// routeSideLoop: on an island that has track, new track is always a side
// loop that leaves the track at a diverge and rejoins it at a merge. The
// player drags out from the track (sideLoopEnds snaps the ends); if they end
// on the track, that is where it rejoins. If they let go in open ground, the
// game finds the way back (returnLeg) to a place further along the track,
// preferring one a train would reach soon after leaving, so the side loop
// runs beside the line rather than far round the island. The travel
// direction is the one that makes it so: trains leave in the direction of
// travel and rejoin flowing with it, whichever end the player began at.
// Adding a way between two points of a network in which every tile reaches
// every other keeps it so; planCircuit checks it all the same.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { stepVector, tileKey } from '../railway/tileSteps';
import { islandOfLand, type TrackGround } from '../railway/trackGround';
import { fingerPullOf } from '../routing/fingerPull';
import type { SearchResult } from '../routing/headingSearch';
import { tileOfIndexIn, type RouteGrid } from '../routing/routeGrid';
import type { RouteRequest } from '../routing/routeTypes';
import { isBesideIsland } from '../routing/whyRouteStops';
import type { TileCoordinate } from '../world/worldState';
import { plannedTrackOf } from './circuitApplication';
import type { CircuitRoute, CircuitStop } from './circuitPlan';
import type { CircuitPlanningOptions, CircuitRouteInput } from './circuitPlanning';
import { buildCircuitRouteGrid } from './circuitRouteGrid';
import { settleCircuit, smallerCircuitShares } from './circuitSettling';
import { drawnLegShape } from './drawnLegShape';
import { junctionPlacesOf, rejoinPlacesFor, type JunctionPlace } from './junctionPlaces';
import { searchLeg, type LegRequest } from './legSearch';
import { whyLegStops } from './legStops';
import type { LoopRailway, LoopStation } from './loopRailwayState';
import { stepsAlongTrack, unreachableSteps } from './networkMeasures';
import { refusedRoute } from './refusedRoute';
import { findReturnLeg } from './returnLeg';
import { tilesOfIndices } from './routeTiles';
import { sideLoopEnds } from './sideLoopEnds';
import { exitEdgesOf, networkOfTrack, type TrackNetwork } from './trackNetwork';

export function routeSideLoop(ground: TrackGround, railway: LoopRailway, request: RouteRequest, settings: LoopRailwaySettings, options: CircuitPlanningOptions = {}): CircuitRoute {
  const plannedTrack = plannedTrackOf(railway);
  const network = networkOfTrack(plannedTrack);
  const grid = buildCircuitRouteGrid(ground, plannedTrack, railway.islandId);
  const stations = Object.values(railway.stations);
  const places = junctionPlacesOf(network, stations, settings);
  if (places.length === 0) {
    return refusedRoute('sideLoop', [request.from, request.to], { reason: 'cannotJoinHere', tile: request.from });
  }
  const ends = sideLoopEnds(grid, network.tiles.map((trackTile) => trackTile.tile), places, request, settings.track);
  const pull = fingerPullOf(grid.widthTiles, grid.heightTiles, ends.fingerFrom, ends.fingerThrough, ends.target, settings.track.routeDrawing);
  const leg: LegRequest = { grid, starts: ends.starts, goals: ends.goals, goalCosts: ends.goalCosts, pull, settings: settings.track };
  const outward = keepingStationsRoom(searchLeg(leg), leg, network, places, stations, settings);
  const drawn = outward.tileIndices;
  const settle = (input: CircuitRouteInput, stop: CircuitStop | null) =>
    settleCircuit({ ground, railway, input, stop, settings, options, smallerCircuits: () => smallerSideLoops(grid, network, places, drawn, stations, settings) });
  if (drawn.length < 2) {
    return refusedRoute('sideLoop', [request.from, request.to], { reason: 'cannotJoinHere', tile: ends.target });
  }
  if (ends.endsOnTrack && outward.reachedGoal) {
    return settle(orientedInput(network, grid, drawn, new Set()), null);
  }
  const stoppedAt = tileOfIndexIn(grid.widthTiles, drawn[drawn.length - 1] ?? 0);
  const islandAt = (tile: TileCoordinate) => islandOfLand(ground, tile);
  const targetIsElsewhere = islandAt(request.to) !== railway.islandId && !isBesideIsland(islandAt, request.to, railway.islandId);
  const openLeg: LegRequest = ends.endsOnTrack ? { ...leg, goals: new Map([[drawn[drawn.length - 1] ?? 0, null]]) } : leg;
  const legStop = outward.reachedGoal ? null : whyLegStops(openLeg, stoppedAt, ends.target, targetIsElsewhere, settings.track);
  const whole = closeSideLoop(grid, network, places, drawn, stations, settings);
  if (whole !== null) {
    return settle(whole, legStop);
  }
  const [partial] = smallerSideLoops(grid, network, places, drawn, stations, settings);
  const noWayBack: CircuitStop = { reason: 'noWayBack', tile: stoppedAt };
  return partial === undefined ? refusedRoute('sideLoop', tilesOfIndices(grid.widthTiles, drawn), noWayBack) : settle(partial, noWayBack);
}

/** For converting an old dead-end branch: a side loop out along its tiles (junction first) and back to the track. */
export function closeSideLoopFromTiles(ground: TrackGround, railway: LoopRailway, branchTiles: readonly TileCoordinate[], settings: LoopRailwaySettings): CircuitRouteInput | null {
  const plannedTrack = plannedTrackOf(railway);
  const network = networkOfTrack(plannedTrack);
  const grid = buildCircuitRouteGrid(ground, plannedTrack, railway.islandId);
  const stations = Object.values(railway.stations);
  const places = junctionPlacesOf(network, stations, settings);
  const drawn = branchTiles.map((tile) => tile.row * grid.widthTiles + tile.column);
  const leaving = networkIndexOf(network, grid, drawn[0] ?? 0);
  return places.some((place) => place.networkIndex === leaving) ? closeSideLoop(grid, network, places, drawn, stations, settings) : null;
}

function* smallerSideLoops(grid: RouteGrid, network: TrackNetwork, places: readonly JunctionPlace[], drawn: readonly number[], stations: readonly LoopStation[], settings: LoopRailwaySettings): Generator<CircuitRouteInput> {
  for (const share of smallerCircuitShares) {
    const smaller = closeSideLoop(grid, network, places, drawn.slice(0, Math.max(2, Math.round(drawn.length * share))), stations, settings);
    if (smaller !== null) {
      yield smaller;
    }
  }
}

/** A leg from track to track whose two ends would crowd a station between them is searched again, rejoining only where that start allows. */
function keepingStationsRoom(found: SearchResult, leg: LegRequest, network: TrackNetwork, places: readonly JunctionPlace[], stations: readonly LoopStation[], settings: LoopRailwaySettings): SearchResult {
  const first = found.tileIndices[0];
  const leaving = first === undefined ? null : networkIndexOf(network, leg.grid, first);
  if (!found.reachedGoal || leaving === null || leg.goalCosts === undefined) {
    return found;
  }
  const rejoins = new Set(rejoinPlacesFor(network, places, leaving, stations, settings).map((place) => place.tile.row * leg.grid.widthTiles + place.tile.column));
  const last = found.tileIndices[found.tileIndices.length - 1] ?? -1;
  if (rejoins.has(last)) {
    return found;
  }
  const goals = new Map([...leg.goals].filter(([index]) => rejoins.has(index)));
  return searchLeg({ ...leg, starts: leg.starts.filter((start) => start.tileIndex === first), goals });
}

/** The side loop made of the drawn leg (from the track) and the way back to the track, or null if there is none. */
function closeSideLoop(
  grid: RouteGrid,
  network: TrackNetwork,
  places: readonly JunctionPlace[],
  drawn: readonly number[],
  stations: readonly LoopStation[],
  settings: LoopRailwaySettings,
): CircuitRouteInput | null {
  const leaving = networkIndexOf(network, grid, drawn[0] ?? 0);
  if (leaving === null) {
    return null;
  }
  const forwards = stepsAlongTrack(network, leaving, 'forwards');
  const backwards = stepsAlongTrack(network, leaving, 'backwards');
  const goals = new Map<number, readonly number[] | null>();
  const goalCosts = new Map<number, number>();
  for (const place of rejoinPlacesFor(network, places, leaving, stations, settings)) {
    const gridIndex = place.tile.row * grid.widthTiles + place.tile.column;
    if (place.networkIndex !== leaving) {
      const alongTrack = Math.min(forwards[place.networkIndex] ?? 0, backwards[place.networkIndex] ?? 0);
      goals.set(gridIndex, place.sideHeadings);
      goalCosts.set(gridIndex, alongTrack * settings.circuits.rejoinTrackDistancePenaltyPerTile);
    }
  }
  const wayBack = findReturnLeg({
    grid,
    drawn,
    goals,
    goalCosts,
    firstHeadings: null,
    preferredSide: sideTowardsTravel(grid, network, leaving, drawn, settings),
    isLongEnough: (back) => drawn.length - 1 + back.length - 1 >= settings.circuits.shortestBranchTiles,
    settings,
  });
  if (wayBack === null) {
    return null;
  }
  const returnKeys = new Set(tilesOfIndices(grid.widthTiles, wayBack.tileIndices.slice(0, -1)).map(tileKey));
  return orientedInput(network, grid, [...drawn, ...wayBack.tileIndices], returnKeys);
}

/** The route the way round that a train reaches its far end soonest after leaving: the side loop runs beside the line. */
function orientedInput(network: TrackNetwork, grid: RouteGrid, route: readonly number[], returnLegTileKeys: ReadonlySet<string>): CircuitRouteInput {
  const first = networkIndexOf(network, grid, route[0] ?? 0);
  const last = networkIndexOf(network, grid, route[route.length - 1] ?? 0);
  const ahead = first === null || last === null ? unreachableSteps : (stepsAlongTrack(network, first, 'forwards')[last] ?? unreachableSteps);
  const behind = first === null || last === null ? unreachableSteps : (stepsAlongTrack(network, last, 'forwards')[first] ?? unreachableSteps);
  const tiles = tilesOfIndices(grid.widthTiles, route);
  return { kind: 'sideLoop', routeTiles: ahead <= behind ? tiles : tiles.reverse(), returnLegTileKeys };
}

/** The side of a straight drawn leg that lies downstream along the track, so the way back heads further along. */
function sideTowardsTravel(grid: RouteGrid, network: TrackNetwork, leaving: number, drawn: readonly number[], settings: LoopRailwaySettings): number {
  const exit = exitEdgesOf(network, leaving)[0];
  if (exit === undefined) {
    return 1;
  }
  const travel = stepVector(exit);
  const sideways = drawnLegShape(grid, drawn, settings).sideways;
  return travel.column * sideways.column + travel.row * sideways.row >= 0 ? 1 : -1;
}

function networkIndexOf(network: TrackNetwork, grid: RouteGrid, gridIndex: number): number | null {
  return network.indexByKey.get(tileKey(tileOfIndexIn(grid.widthTiles, gridIndex))) ?? null;
}
