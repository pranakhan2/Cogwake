// Waking dormant track. The moment a dormant line is built and closed, it
// joins the network and trains may use it:
// - a ring, on an island with no track in service yet, wakes as the first
//   loop, trains running clockwise as seen on the map (and the free first
//   train is sent);
// - a line with both ends joined to track in service wakes as a side loop,
//   leaving the track at one end (a diverge) and rejoining it at the other
//   (a merge), the way it was drawn if that keeps the rules, otherwise the
//   other way. Adding a way between two points of a network in which every
//   tile reaches every other keeps it so.
// A line that cannot wake (a junction where none may go, too short, too
// little room for the trains) stays dormant, and the reason is given in
// plain words, so the player can mend it. Nothing here changes anything but
// wakeReadyTrack.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { headingOf } from '../routing/routeGrid';
import { tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { dormantLinesOf, dormantLineThrough, type DormantLine } from './dormantLines';
import { grantFirstTrainIfDue } from './firstTrainGrant';
import { junctionPlacesOf } from './junctionPlaces';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { DormantTrackTile, IssueLoopRailwayId, LoopRailway, LoopStation, LoopTrackTile } from './loopRailwayState';
import { findTrackProblems } from './networkInvariant';
import { stretchHoldsStation } from './plainStretches';
import { edgeBetween } from './routeTiles';
import { buildNetwork, networkOfTrack } from './trackNetwork';
import { networkHoldsTrains } from './trainCapacity';

/** Why a closed line cannot wake; each names the tile to show it at. */
export type WakingRefusal =
  | { readonly reason: 'junctionNotAllowedHere'; readonly tile: TileCoordinate } // Junctions go on plain straight track, square to the side, clear of stations.
  | { readonly reason: 'loopTooShort'; readonly tile: TileCoordinate; readonly lengthTiles: number; readonly shortestTiles: number }
  | { readonly reason: 'trainsWouldNotFit'; readonly tile: TileCoordinate } // The trains would have too little room to run.
  | { readonly reason: 'notJoinedToTheRailway'; readonly tile: TileCoordinate } // A second loop of its own: it must join the railway.
  | { readonly reason: 'wouldBreakNetwork'; readonly tile: TileCoordinate }; // A safeguard: the network would lose its circuits.

export type WakingRefusalReason = WakingRefusal['reason'];

/** What would happen to a dormant line once it is built. */
export type WakingOutlook =
  | { readonly kind: 'staysDormant'; readonly openEnds: readonly TileCoordinate[] }
  | { readonly kind: 'wakes'; readonly isFirstLoop: boolean; readonly travelTiles: readonly TileCoordinate[]; readonly track: Readonly<Record<string, LoopTrackTile>> }
  | { readonly kind: 'cannotWake'; readonly refusal: WakingRefusal };

/** What waking needs to know of the railway besides the line. */
export interface WakingContext {
  readonly track: Readonly<Record<string, LoopTrackTile>>;
  readonly dormantTrack: Readonly<Record<string, DormantTrackTile>>;
  readonly stations: readonly LoopStation[];
  readonly closedStations: readonly LoopStation[];
  readonly wagonCounts: readonly number[];
}

/**
 * Whether the line would wake, and as what. `drawnOrder` is the stretch just
 * drawn, in the order the finger drew it: a side loop runs that way if it can.
 */
export function wakingOutlookOf(context: WakingContext, line: DormantLine, drawnOrder: readonly TileCoordinate[], settings: LoopRailwaySettings): WakingOutlook {
  if (line.isRing) {
    return firstLoopOutlook(context, line, settings);
  }
  if (line.firstJoin === null || line.lastJoin === null) {
    return { kind: 'staysDormant', openEnds: line.openEnds };
  }
  const forwards = [line.firstJoin, ...line.tiles, line.lastJoin];
  const backwards = [...forwards].reverse();
  const preferred = runsForwards(line, drawnOrder) ? [forwards, backwards] : [backwards, forwards];
  const outlooks = preferred.map((route) => sideLoopOutlook(context, route, settings));
  return outlooks.find((outlook) => outlook.kind === 'wakes') ?? outlooks[0] ?? { kind: 'staysDormant', openEnds: [] };
}

/** Wakes every built, closed dormant line that can wake, until none more can; reports what woke and the free train. */
export function wakeReadyTrack(railway: LoopRailway, settings: LoopRailwaySettings, issueId: IssueLoopRailwayId, tick: number, drawnOrder: readonly TileCoordinate[] = []): LoopRailwayEvent[] {
  const events: LoopRailwayEvent[] = [];
  for (let wokeOne = true; wokeOne; ) {
    wokeOne = false;
    for (const line of dormantLinesOf(railway.dormantTrack, railway.track).filter((candidate) => candidate.isBuilt)) {
      const outlook = wakingOutlookOf(wakingContextOf(railway), line, drawnOrder, settings);
      if (outlook.kind === 'wakes') {
        wake(railway, line, outlook.track);
        events.push({ kind: 'trackWoke', tiles: outlook.travelTiles, isFirstLoop: outlook.isFirstLoop });
        wokeOne = true;
        break;
      }
    }
  }
  return [...events, ...grantFirstTrainIfDue(railway, settings, issueId, tick)];
}

export function wakingContextOf(railway: LoopRailway): WakingContext {
  return {
    track: railway.track,
    dormantTrack: railway.dormantTrack,
    stations: Object.values(railway.stations),
    closedStations: Object.values(railway.closedStations),
    wagonCounts: [...Object.values(railway.trains), ...railway.trainsOnTheWay.map((delivery) => delivery.train)]
      .sort((first, second) => first.id.localeCompare(second.id))
      .map((train) => train.wagons.length),
  };
}

function wake(railway: LoopRailway, line: DormantLine, track: Readonly<Record<string, LoopTrackTile>>): void {
  const lineKeys = new Set(line.tiles.map(tileKey));
  railway.track = { ...track };
  const dormantTrack = { ...railway.dormantTrack };
  lineKeys.forEach((key) => delete dormantTrack[key]);
  railway.dormantTrack = dormantTrack;
  for (const station of Object.values(railway.closedStations)) {
    if (lineKeys.has(tileKey(station.tile))) {
      delete railway.closedStations[station.id];
      railway.stations[station.id] = station;
    }
  }
  railway.trackRevision += 1;
}

/** True when the line, from its first tile to its last, runs the way the finger drew (or nothing says otherwise). */
function runsForwards(line: DormantLine, drawnOrder: readonly TileCoordinate[]): boolean {
  const position = new Map(line.tiles.map((tile, index) => [tileKey(tile), index]));
  const drawnFirst = drawnOrder[0] === undefined ? undefined : position.get(tileKey(drawnOrder[0]));
  const drawnLast = drawnOrder[drawnOrder.length - 1] === undefined ? undefined : position.get(tileKey(drawnOrder[drawnOrder.length - 1] ?? { column: 0, row: 0 }));
  return drawnFirst === undefined || drawnLast === undefined || drawnFirst <= drawnLast;
}

function firstLoopOutlook(context: WakingContext, line: DormantLine, settings: LoopRailwaySettings, ring: readonly TileCoordinate[] = clockwise(line.tiles)): WakingOutlook {
  const first = line.tiles[0] ?? { column: 0, row: 0 };
  if (Object.keys(context.track).length > 0) {
    return { kind: 'cannotWake', refusal: { reason: 'notJoinedToTheRailway', tile: first } };
  }
  const shortest = settings.circuits.shortestFirstLoopTiles;
  if (line.tiles.length < shortest) {
    return { kind: 'cannotWake', refusal: { reason: 'loopTooShort', tile: first, lengthTiles: line.tiles.length, shortestTiles: shortest } };
  }
  const track: Record<string, LoopTrackTile> = {};
  ring.forEach((tile, index) => {
    const next = ring[(index + 1) % ring.length] ?? tile;
    track[tileKey(tile)] = awakeTile(context.dormantTrack[tileKey(tile)], tile, [edgeBetween(tile, next)]);
  });
  return checkedOutlook(context, track, ring, true, [first, first], settings);
}

/**
 * Wakes a dormant ring as the first loop with trains running round it in
 * the order given rather than clockwise (an old save's loop keeps the way
 * its trains ran); false if it cannot wake.
 */
export function wakeRingInOrder(railway: LoopRailway, ringInTravelOrder: readonly TileCoordinate[], settings: LoopRailwaySettings): boolean {
  const first = ringInTravelOrder[0];
  const line = first === undefined ? null : dormantLineThrough(railway.dormantTrack, railway.track, first);
  if (line === null || !line.isRing || line.tiles.length !== ringInTravelOrder.length) {
    return false;
  }
  const outlook = firstLoopOutlook(wakingContextOf(railway), line, settings, ringInTravelOrder);
  if (outlook.kind !== 'wakes') {
    return false;
  }
  wake(railway, line, outlook.track);
  return true;
}

/** A side loop along `route`: the track it leaves, its new tiles, the track it rejoins. */
function sideLoopOutlook(context: WakingContext, route: readonly TileCoordinate[], settings: LoopRailwaySettings): WakingOutlook {
  const leaving = route[0] ?? { column: 0, row: 0 };
  const rejoining = route[route.length - 1] ?? leaving;
  const newTiles = route.slice(1, -1);
  const refuse = (refusal: WakingRefusal): WakingOutlook => ({ kind: 'cannotWake', refusal });
  if (tileKey(leaving) === tileKey(rejoining)) {
    return refuse({ reason: 'junctionNotAllowedHere', tile: leaving });
  }
  const places = new Map(junctionPlacesOf(networkOfTrack(context.track), context.stations, settings, context.wagonCounts).map((place) => [tileKey(place.tile), place]));
  for (const [junction, neighbour] of [
    [leaving, route[1]],
    [rejoining, route[route.length - 2]],
  ] as const) {
    const place = places.get(tileKey(junction));
    if (neighbour === undefined || place === undefined || !place.sideHeadings.includes(headingOf(edgeBetween(junction, neighbour)))) {
      return refuse({ reason: 'junctionNotAllowedHere', tile: junction });
    }
  }
  const shortest = settings.circuits.shortestBranchTiles;
  if (newTiles.length < shortest) {
    return refuse({ reason: 'loopTooShort', tile: rejoining, lengthTiles: newTiles.length, shortestTiles: shortest });
  }
  const track: Record<string, LoopTrackTile> = { ...context.track };
  const leavingTile = track[tileKey(leaving)];
  const firstNew = route[1] ?? leaving;
  if (leavingTile !== undefined) {
    track[tileKey(leaving)] = { ...leavingTile, exitEdges: [...leavingTile.exitEdges, edgeBetween(leaving, firstNew)] };
  }
  newTiles.forEach((tile, index) => {
    const next = route[index + 2] ?? rejoining;
    track[tileKey(tile)] = awakeTile(context.dormantTrack[tileKey(tile)], tile, [edgeBetween(tile, next)]);
  });
  return checkedOutlook(context, track, newTiles, false, [leaving, rejoining], settings);
}

/** The safeguards every waking passes: the loop rule itself, room for every station, and room for the trains. */
function checkedOutlook(
  context: WakingContext,
  track: Record<string, LoopTrackTile>,
  travelTiles: readonly TileCoordinate[],
  isFirstLoop: boolean,
  ends: readonly [TileCoordinate, TileCoordinate],
  settings: LoopRailwaySettings,
): WakingOutlook {
  const network = buildNetwork(track);
  const problem = findTrackProblems(track, network)[0];
  if (problem !== undefined) {
    return { kind: 'cannotWake', refusal: { reason: 'wouldBreakNetwork', tile: problem.tile } };
  }
  const wokenKeys = new Set(travelTiles.map(tileKey));
  const stationsAfter = [...context.stations, ...context.closedStations.filter((station) => wokenKeys.has(tileKey(station.tile)))];
  const cramped = stationsAfter.find((station) => !stretchHoldsStation(network, network.indexByKey.get(tileKey(station.tile)) ?? -1, settings, context.wagonCounts));
  if (cramped !== undefined) {
    // A junction would leave a station too little plain track; blame the nearer end.
    const distance = (tile: TileCoordinate) => Math.hypot(tile.column - cramped.tile.column, tile.row - cramped.tile.row);
    const nearer = distance(ends[0]) <= distance(ends[1]) ? ends[0] : ends[1];
    return { kind: 'cannotWake', refusal: { reason: 'junctionNotAllowedHere', tile: nearer } };
  }
  if (!networkHoldsTrains(network, context.wagonCounts, settings)) {
    return { kind: 'cannotWake', refusal: { reason: 'trainsWouldNotFit', tile: ends[1] } };
  }
  return { kind: 'wakes', isFirstLoop, travelTiles, track };
}

function awakeTile(dormant: DormantTrackTile | undefined, tile: TileCoordinate, exitEdges: TileEdge[]): LoopTrackTile {
  return {
    tile: { ...tile },
    railLevel: dormant?.railLevel ?? 0,
    isBridge: dormant?.isBridge ?? false,
    hasLevelCrossing: dormant?.hasLevelCrossing ?? false,
    exitEdges,
  };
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

