// Railways put straight into a test GameState, finished at once, through the
// loop railway's own rules (no payment, no works): a loop of track, stations
// on it and trains. Also a helper that finishes every works under way.

import { gameData, type GameData, type WagonKind } from '../../src/game-data';
import type { GameState, TileCoordinate } from '../../src/simulation/GameState';
import { finishCircuitStep, layCircuit } from '../../src/simulation/loopRailway/circuitWorks';
import type { LoopRailway, LoopStation, LoopTrain } from '../../src/simulation/loopRailway/loopRailwayState';
import { placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { issueRailwayIdFor, railwayOfIsland } from '../../src/simulation/trains/islandRailways';
import { trackGroundOf } from '../../src/simulation/works/worksGround';
import { advanceWorks } from '../../src/simulation/works/worksSystem';
import { tileAt } from '../../src/simulation/world/tileMap';
import { requireValue } from './testWorld';

/** The tiles of a straight run along a row or a column, both ends included. */
export function straightRun(from: TileCoordinate, to: TileCoordinate): TileCoordinate[] {
  const length = Math.max(Math.abs(to.column - from.column), Math.abs(to.row - from.row));
  const stepColumn = Math.sign(to.column - from.column);
  const stepRow = Math.sign(to.row - from.row);
  return Array.from({ length: length + 1 }, (_unused, index) => ({ column: from.column + index * stepColumn, row: from.row + index * stepRow }));
}

/**
 * A rectangle of track in travel order: along the straight run from `from`
 * to `to`, then across `depth` tiles square to it (towards higher rows or
 * columns when positive, lower when negative), back alongside the run, and
 * across again to the start.
 */
export function loopAlong(from: TileCoordinate, to: TileCoordinate, depth: number): TileCoordinate[] {
  const alongRow = from.row === to.row;
  const across = (tile: TileCoordinate, by: number) => (alongRow ? { column: tile.column, row: tile.row + by } : { column: tile.column + by, row: tile.row });
  const farFrom = across(from, depth);
  const farTo = across(to, depth);
  const out = straightRun(from, to);
  const down = straightRun(to, farTo).slice(1);
  const back = straightRun(farTo, farFrom).slice(1);
  const up = straightRun(farFrom, from).slice(1, -1);
  return [...out, ...down, ...back, ...up];
}

/**
 * Lays the drawn tiles as one circuit, finished at once: the island's first
 * loop (each tile once round), or a side loop from track back to track.
 * Fails the test if the railway rules refuse it.
 */
export function layFinishedLoop(state: GameState, routeTiles: readonly TileCoordinate[], data: GameData = gameData): LoopRailway {
  const islandId = requireValue(tileAt(state.map, requireValue(routeTiles[0], 'first tile'))?.islandId, 'island of the track');
  const railway = railwayOfIsland(state, islandId);
  const hasTrack = Object.keys(railway.track).length > 0;
  const input = { kind: hasTrack ? 'sideLoop' : 'firstLoop', routeTiles, returnLegTileKeys: new Set<string>() } as const;
  const issueId = issueRailwayIdFor(state);
  const result = layCircuit(trackGroundOf(state), railway, input, data.railway, issueId);
  if (!result.laid) {
    throw new Error(`Test track was refused: ${JSON.stringify(result.refusal)}`);
  }
  for (let step = 0; step < result.circuit.stepCount; step += 1) {
    finishCircuitStep(railway, result.circuit.id, data.railway, issueId, state.tick);
  }
  return railway;
}

/** Takes every train off the railway (the free first train included), for tests of a railway no train runs on. */
export function removeAllTrains(railway: LoopRailway): void {
  railway.trains = {};
  railway.trainsOnTheWay = [];
}

export function addStation(state: GameState, tile: TileCoordinate, data: GameData = gameData): LoopStation {
  const islandId = requireValue(tileAt(state.map, tile)?.islandId, 'island of the station');
  const railway = requireValue(state.railways[islandId], 'railway');
  const result = placeLoopStation(railway, tile, data.railway, issueRailwayIdFor(state));
  if (!result.placed) {
    throw new Error(`Test station was refused: ${result.refusal}`);
  }
  return result.station;
}

export function addTrain(state: GameState, railway: LoopRailway, wagons: readonly WagonKind[], nearTile: TileCoordinate | null = null, data: GameData = gameData): LoopTrain {
  const result = buyLoopTrain(railway, wagons, data.railway, issueRailwayIdFor(state), nearTile);
  if (!result.bought) {
    throw new Error(`Test train was refused: ${result.refusal}`);
  }
  return result.train;
}

/** Builds every step of every works at once, as if the builders were done. */
export function finishAllWorks(state: GameState, data: GameData = gameData): void {
  for (let guard = 0; guard < 10_000 && Object.keys(state.works).length > 0; guard += 1) {
    for (const works of Object.values(state.works)) {
      works.workDoneOnStepSeconds = works.remainingSteps[0]?.workRequiredSeconds ?? 0;
    }
    advanceWorks(state, data);
  }
}
