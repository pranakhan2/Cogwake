// planCircuit: turns a circuit's route into the plan the interface draws and
// the player confirms. The route is checked tile by tile (circuitChecks);
// the plan gives every new piece its travel direction, counts length, cost,
// climbs and bridges, and the time round the circuit. As a safeguard the
// network with the circuit added is checked against the loop rule itself
// (networkInvariant), and against the trains' room (trainCapacity). Nothing
// is changed.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts, covers, shortfallBetween } from '../economy/resourceAmounts';
import { islandOfLand, type TrackGround } from '../railway/trackGround';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { addCircuitToTrack, plannedTrackOf } from './circuitApplication';
import { checkCircuitRoute } from './circuitChecks';
import type { CircuitKind, CircuitPlan, CircuitRefusal, PlannedPiece } from './circuitPlan';
import { secondsRoundCircuit } from './circuitTiming';
import type { LoopRailway, LoopTrackTile } from './loopRailwayState';
import { findTrackProblems } from './networkInvariant';
import { edgeBetween } from './routeTiles';
import { networkOfTrack } from './trackNetwork';
import { stretchHoldsStation } from './plainStretches';
import { networkHoldsTrains, wagonCountsOf } from './trainCapacity';

export interface CircuitPlanningOptions {
  /** What the island's storehouses hold; if given, a plan costing more is refused. */
  readonly availableResources?: ResourceAmounts;
}

export interface CircuitRouteInput {
  readonly kind: CircuitKind;
  readonly routeTiles: readonly TileCoordinate[];
  /** Tiles of the way back the game found (as tileKey strings), flagged in the plan for the preview. */
  readonly returnLegTileKeys: ReadonlySet<string>;
}

export function planCircuit(ground: TrackGround, railway: LoopRailway, input: CircuitRouteInput, settings: LoopRailwaySettings, options: CircuitPlanningOptions = {}): CircuitPlan {
  const islandId = input.routeTiles.map((tile) => islandOfLand(ground, tile)).find((island) => island !== null) ?? null;
  const firstTile = input.routeTiles[0] ?? { column: 0, row: 0 };
  if (islandId === null || islandId !== railway.islandId) {
    return refusedPlan(input, { reason: 'offTheIsland', tile: firstTile });
  }
  const plannedTrack = plannedTrackOf(railway);
  const checked = checkCircuitRoute(ground, plannedTrack, Object.values(railway.stations), input.kind, input.routeTiles, islandId, settings);
  const isFirstLoop = input.kind === 'firstLoop';
  const line = isFirstLoop ? [...checked.newTiles] : [...input.routeTiles];
  const pieces = checked.newTiles.map((tile, index): PlannedPiece => {
    const position = isFirstLoop ? index : index + 1;
    const before = line[(position - 1 + line.length) % line.length] ?? tile;
    const after = line[(position + 1) % line.length] ?? tile;
    return {
      tile,
      railLevel: checked.railLevels[index] ?? 0,
      isBridge: checked.isBridge[index] ?? false,
      hasLevelCrossing: !(checked.isBridge[index] ?? false) && (ground.roadAt?.(tile) ?? null) !== null,
      entryEdge: edgeBetween(tile, before),
      exitEdge: edgeBetween(tile, after),
      isReturnLeg: input.returnLegTileKeys.has(tileKey(tile)),
    };
  });
  const cost = costOfPieces(pieces, settings);
  const refusals = [...checked.refusals, ...affordabilityRefusals(cost, options)];
  const leavesFrom = isFirstLoop ? null : (input.routeTiles[0] ?? null);
  const rejoinsAt = isFirstLoop ? null : (input.routeTiles[input.routeTiles.length - 1] ?? null);
  // The track as it would be, built once: the network checks and the round time both read it.
  const trackWithPlan = refusals.length === 0 ? trackWith(plannedTrack, pieces, leavesFrom) : null;
  if (trackWithPlan !== null) {
    refusals.push(...networkRefusals(railway, trackWithPlan, pieces, leavesFrom, settings));
  }
  const isBuildable = refusals.length === 0;
  return {
    islandId,
    kind: input.kind,
    routeTiles: isFirstLoop ? line : [...input.routeTiles],
    pieces,
    leavesFrom,
    rejoinsAt,
    lengthTiles: pieces.length,
    cost,
    steepestClimbLevels: checked.steepestClimbLevels,
    slopeCount: checked.slopeCount,
    bridges: checked.bridges,
    secondsRound: isBuildable && trackWithPlan !== null ? secondsRoundCircuit(trackWithPlan, pieces, settings) : null,
    refusals,
    isBuildable,
  };
}

export function costOfPieces(pieces: readonly Pick<PlannedPiece, 'isBridge'>[], settings: LoopRailwaySettings): ResourceAmounts {
  return pieces.reduce<ResourceAmounts>((total, piece) => addAmounts(total, piece.isBridge ? settings.track.bridgeCostPerTile : settings.track.trackCostPerTile), {});
}

/** The track tiles a plan's pieces become, each with the one edge it is left by. */
export function trackTilesOfPieces(pieces: readonly PlannedPiece[]): LoopTrackTile[] {
  return pieces.map((piece) => ({
    tile: { ...piece.tile },
    railLevel: piece.railLevel,
    isBridge: piece.isBridge,
    hasLevelCrossing: piece.hasLevelCrossing,
    exitEdges: [piece.exitEdge],
  }));
}

function trackWith(plannedTrack: Readonly<Record<string, LoopTrackTile>>, pieces: readonly PlannedPiece[], leavesFrom: TileCoordinate | null): Record<string, LoopTrackTile> {
  const track = { ...plannedTrack };
  const first = pieces[0];
  const leavingEdge = leavesFrom === null || first === undefined ? null : edgeBetween(leavesFrom, first.tile);
  // The leaving tile is copied before it gains its side exit, so the planned track is left as it was.
  const leaving = leavesFrom === null ? undefined : track[tileKey(leavesFrom)];
  if (leavesFrom !== null && leaving !== undefined) {
    track[tileKey(leavesFrom)] = { ...leaving, exitEdges: [...leaving.exitEdges] };
  }
  addCircuitToTrack(track, { tiles: trackTilesOfPieces(pieces), leavesFrom, leavingEdge });
  return track;
}

function networkRefusals(
  railway: LoopRailway,
  track: Readonly<Record<string, LoopTrackTile>>,
  pieces: readonly PlannedPiece[],
  leavesFrom: TileCoordinate | null,
  settings: LoopRailwaySettings,
): CircuitRefusal[] {
  const lastTile = pieces[pieces.length - 1]?.tile ?? { column: 0, row: 0 };
  const network = networkOfTrack(track);
  const problem = findTrackProblems(track, network)[0];
  if (problem !== undefined) {
    return [{ reason: 'wouldBreakNetwork', tile: problem.tile }];
  }
  const crampedStation = Object.values(railway.stations).find((station) => !stretchHoldsStation(network, network.indexByKey.get(tileKey(station.tile)) ?? -1, settings));
  if (crampedStation !== undefined) {
    // Together the circuit's two ends would leave a station too little plain track; blame the nearer end.
    const ends = [leavesFrom ?? lastTile, lastTile];
    const distance = (tile: TileCoordinate) => Math.hypot(tile.column - crampedStation.tile.column, tile.row - crampedStation.tile.row);
    return [{ reason: 'junctionNotAllowedHere', tile: ends.sort((first, second) => distance(first) - distance(second))[0] ?? lastTile }];
  }
  return networkHoldsTrains(network, wagonCountsOf(railway), settings) ? [] : [{ reason: 'trainsWouldNotFit', tile: lastTile }];
}

function affordabilityRefusals(cost: ResourceAmounts, options: CircuitPlanningOptions): CircuitRefusal[] {
  if (options.availableResources === undefined || covers(options.availableResources, cost)) {
    return [];
  }
  return [{ reason: 'cannotAfford', missingResources: shortfallBetween(options.availableResources, cost) }];
}

function refusedPlan(input: CircuitRouteInput, refusal: CircuitRefusal): CircuitPlan {
  return {
    islandId: null,
    kind: input.kind,
    routeTiles: input.routeTiles,
    pieces: [],
    leavesFrom: null,
    rejoinsAt: null,
    lengthTiles: 0,
    cost: {},
    steepestClimbLevels: 0,
    slopeCount: 0,
    bridges: [],
    secondsRound: null,
    refusals: [refusal],
    isBuildable: false,
  };
}
