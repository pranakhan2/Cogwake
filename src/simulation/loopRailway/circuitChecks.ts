// The tile-by-tile rules a circuit's route must meet. The hand-drawn
// railway's rules still apply: new track stays on the island, off
// buildings, off reserved tiles and off existing track; neighbouring tiles
// differ by at most a level; bridges are straight, level and short
// (railway/bridgeChecks, reused); roads are crossed square-on. The loop
// rules add: the route closes (the first loop on itself, a side loop on
// track), a side loop leaves and rejoins at plain straight track square to
// the side, and the circuit is not too short.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { IslandId } from '../entityIds';
import { checkBridges } from '../railway/bridgeChecks';
import { groundLevel, hasBuilding, islandOfLand, isWater, type TrackGround } from '../railway/trackGround';
import type { BridgeSpan, TrackRefusal } from '../railway/trackPlan';
import { areEdgeNeighbours, edgeTowards, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { CircuitKind, CircuitRefusal } from './circuitPlan';
import { junctionPlacesOf } from './junctionPlaces';
import type { LoopStation, LoopTrackTile } from './loopRailwayState';
import { networkOfTrack } from './trackNetwork';
import { headingOf } from '../routing/routeGrid';

export interface CheckedCircuitRoute {
  /** The new tiles in travel order, with their rail levels and whether each is a bridge. */
  readonly newTiles: readonly TileCoordinate[];
  readonly railLevels: readonly number[];
  readonly isBridge: readonly boolean[];
  readonly bridges: readonly BridgeSpan[];
  readonly steepestClimbLevels: number;
  readonly slopeCount: number;
  readonly refusals: CircuitRefusal[];
}

interface Found {
  readonly routeIndex: number;
  readonly refusal: CircuitRefusal;
}

export function checkCircuitRoute(
  ground: TrackGround,
  plannedTrack: Readonly<Record<string, LoopTrackTile>>,
  stations: readonly LoopStation[],
  kind: CircuitKind,
  routeTiles: readonly TileCoordinate[],
  islandId: IslandId,
  settings: LoopRailwaySettings,
): CheckedCircuitRoute {
  const found: Found[] = [];
  const refuse = (routeIndex: number, refusal: CircuitRefusal) => found.push({ routeIndex, refusal });
  const isFirstLoop = kind === 'firstLoop';
  // Checked as one line: the first loop from its first dry tile round and back onto it, a side loop end to end.
  const line = isFirstLoop ? closedLineOf(ground, routeTiles) : [...routeTiles];
  const newIndices = isFirstLoop ? line.slice(0, -1).map((_tile, index) => index) : line.slice(1, -1).map((_tile, index) => index + 1);
  const railLevels = line.map((tile) => plannedTrack[tileKey(tile)]?.railLevel ?? groundLevel(ground, tile));
  if (isFirstLoop) {
    checkFirstLoopEnds(plannedTrack, routeTiles, refuse);
  } else {
    checkSideLoopEnds(plannedTrack, stations, line, refuse, settings);
  }
  checkStepsJoin(line, refuse);
  checkTilesAreFree(ground, plannedTrack, line, newIndices, islandId, refuse);
  const bridges = checkBridges(ground, line, islandId, railLevels, settings.track, (routeIndex, refusal) => refuse(routeIndex, asCircuitRefusal(refusal)));
  const isBridge = line.map((tile) => isWater(ground, tile));
  const climbs = checkGradients(line, railLevels, isBridge, settings, refuse);
  checkRoadCrossings(ground, line, newIndices, refuse);
  const shortest = isFirstLoop ? settings.circuits.shortestFirstLoopTiles : settings.circuits.shortestBranchTiles;
  if (newIndices.length < shortest) {
    const tile = line[line.length - 1] ?? { column: 0, row: 0 };
    refuse(line.length - 1, { reason: 'circuitTooShort', tile, lengthTiles: newIndices.length, shortestTiles: shortest });
  }
  return {
    newTiles: newIndices.map((index) => line[index] ?? { column: 0, row: 0 }),
    railLevels: newIndices.map((index) => railLevels[index] ?? 0),
    isBridge: newIndices.map((index) => isBridge[index] ?? false),
    bridges,
    steepestClimbLevels: climbs.steepest,
    slopeCount: climbs.slopes,
    refusals: found.sort((first, second) => first.routeIndex - second.routeIndex).map((entry) => entry.refusal),
  };
}

/** The loop's tiles from its first dry tile round, with that tile again at the end, so bridges have both banks. */
function closedLineOf(ground: TrackGround, ring: readonly TileCoordinate[]): TileCoordinate[] {
  const firstDry = Math.max(ring.findIndex((tile) => !isWater(ground, tile)), 0);
  const rotated = [...ring.slice(firstDry), ...ring.slice(0, firstDry)];
  return rotated.length === 0 ? [] : [...rotated, rotated[0] ?? { column: 0, row: 0 }];
}

function checkFirstLoopEnds(plannedTrack: Readonly<Record<string, LoopTrackTile>>, ring: readonly TileCoordinate[], refuse: (index: number, refusal: CircuitRefusal) => void): void {
  const first = ring[0] ?? { column: 0, row: 0 };
  if (Object.keys(plannedTrack).length > 0) {
    refuse(0, { reason: 'firstLoopAlreadyLaid', tile: first });
  }
  if (ring.length < 2) {
    refuse(0, { reason: 'dragTooShort', tile: first });
  }
}

function checkSideLoopEnds(
  plannedTrack: Readonly<Record<string, LoopTrackTile>>,
  stations: readonly LoopStation[],
  line: readonly TileCoordinate[],
  refuse: (index: number, refusal: CircuitRefusal) => void,
  settings: LoopRailwaySettings,
): void {
  const places = new Map(junctionPlacesOf(networkOfTrack(plannedTrack), stations, settings).map((place) => [tileKey(place.tile), place]));
  const ends = [
    { routeIndex: 0, junction: line[0], newNeighbour: line[1] },
    { routeIndex: line.length - 1, junction: line[line.length - 1], newNeighbour: line[line.length - 2] },
  ];
  for (const end of ends) {
    if (end.junction === undefined || end.newNeighbour === undefined || plannedTrack[tileKey(end.junction)] === undefined) {
      refuse(end.routeIndex, { reason: 'notACircuit', tile: end.junction ?? { column: 0, row: 0 } });
      continue;
    }
    const edge = edgeTowards(end.junction, end.newNeighbour);
    const place = places.get(tileKey(end.junction));
    if (place === undefined || edge === null || !place.sideHeadings.includes(headingOf(edge))) {
      refuse(end.routeIndex, { reason: 'junctionNotAllowedHere', tile: end.junction });
    }
  }
  if (line.length > 1 && tileKey(line[0] ?? { column: 0, row: 0 }) === tileKey(line[line.length - 1] ?? { column: 0, row: 0 })) {
    refuse(line.length - 1, { reason: 'junctionNotAllowedHere', tile: line[0] ?? { column: 0, row: 0 } });
  }
}

function checkStepsJoin(line: readonly TileCoordinate[], refuse: (index: number, refusal: CircuitRefusal) => void): void {
  for (let index = 1; index < line.length; index += 1) {
    const before = line[index - 1];
    const here = line[index];
    if (before !== undefined && here !== undefined && !areEdgeNeighbours(before, here)) {
      refuse(index, { reason: 'notACircuit', tile: here });
      return;
    }
  }
}

function checkTilesAreFree(
  ground: TrackGround,
  plannedTrack: Readonly<Record<string, LoopTrackTile>>,
  line: readonly TileCoordinate[],
  newIndices: readonly number[],
  islandId: IslandId,
  refuse: (index: number, refusal: CircuitRefusal) => void,
): void {
  const seen = new Set<string>();
  for (const index of newIndices) {
    const tile = line[index];
    if (tile === undefined) {
      continue;
    }
    if (seen.has(tileKey(tile))) {
      refuse(index, { reason: 'crossesItself', tile });
    } else if (plannedTrack[tileKey(tile)] !== undefined) {
      refuse(index, { reason: 'crossesTrack', tile });
    } else if (!isWater(ground, tile) && islandOfLand(ground, tile) !== islandId) {
      refuse(index, { reason: 'offTheIsland', tile });
    } else if (hasBuilding(ground, tile)) {
      refuse(index, { reason: 'throughBuilding', tile });
    } else if (ground.reservedTileKeys?.has(tileKey(tile)) === true) {
      refuse(index, { reason: 'tileReserved', tile });
    }
    seen.add(tileKey(tile));
  }
}

function checkGradients(
  line: readonly TileCoordinate[],
  railLevels: readonly number[],
  isBridge: readonly boolean[],
  settings: LoopRailwaySettings,
  refuse: (index: number, refusal: CircuitRefusal) => void,
): { steepest: number; slopes: number } {
  let steepest = 0;
  let slopes = 0;
  for (let index = 1; index < line.length; index += 1) {
    if (isBridge[index - 1] === true || isBridge[index] === true) {
      continue;
    }
    const fromLevel = railLevels[index - 1] ?? 0;
    const toLevel = railLevels[index] ?? 0;
    const climb = Math.abs(toLevel - fromLevel);
    steepest = Math.max(steepest, climb);
    slopes += climb > 0 ? 1 : 0;
    if (climb > settings.track.largestClimbBetweenTrackTilesLevels) {
      refuse(index, { reason: 'tooSteep', tile: line[index] ?? { column: 0, row: 0 }, fromLevel, toLevel });
    }
  }
  return { steepest, slopes };
}

function checkRoadCrossings(ground: TrackGround, line: readonly TileCoordinate[], newIndices: readonly number[], refuse: (index: number, refusal: CircuitRefusal) => void): void {
  for (const index of newIndices) {
    const tile = line[index];
    const road = tile === undefined ? null : (ground.roadAt?.(tile) ?? null);
    const before = line[index - 1];
    const after = line[index + 1];
    if (tile === undefined || road === null) {
      continue;
    }
    const alongRow = before !== undefined && after !== undefined && before.row === tile.row && after.row === tile.row;
    const alongColumn = before !== undefined && after !== undefined && before.column === tile.column && after.column === tile.column;
    if (!((alongRow && road === 'straightAlongColumn') || (alongColumn && road === 'straightAlongRow'))) {
      refuse(index, { reason: 'roadCrossingNotSquare', tile });
    }
  }
}

/** checkBridges reports only tile-rule refusals; anything else would be a safeguard. */
function asCircuitRefusal(refusal: TrackRefusal): CircuitRefusal {
  switch (refusal.reason) {
    case 'offTheIsland':
    case 'bridgeTooLong':
    case 'bridgeNotStraight':
    case 'bridgeNotLevel':
    case 'bridgeHasNoFarBank':
      return refusal;
    default:
      return { reason: 'wouldBreakNetwork', tile: 'tile' in refusal ? refusal.tile : { column: 0, row: 0 } };
  }
}
