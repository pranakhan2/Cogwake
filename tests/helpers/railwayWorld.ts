// Railways put straight into a test GameState, finished at once, through the
// loop railway's own rules (no payment, no works): a loop of track, stations
// on it and trains. Also a helper that finishes every works under way.

import { gameData, type GameData, type WagonKind } from '../../src/game-data';
import type { GameState, TileCoordinate } from '../../src/simulation/GameState';
import { finishStretchStep, layStretch } from '../../src/simulation/loopRailway/stretchWorks';
import { layStretchCommandFor, planDrawnStretch } from '../../src/simulation/works/routePreviews';
import type { LayStretchCommand } from '../../src/simulation/commands/commandTypes';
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
 * The line a test player draws for a loop: on an island with no track in
 * service a ring (each tile once round) is drawn round and back onto its
 * first tile, so it wakes as the first loop; a side loop is drawn as given,
 * from track back to track.
 */
export function lineToDraw(state: GameState, routeTiles: readonly TileCoordinate[]): TileCoordinate[] {
  const first = requireValue(routeTiles[0], 'first tile');
  const islandId = tileAt(state.map, first)?.islandId ?? null;
  const hasTrack = islandId !== null && Object.keys(state.railways[islandId]?.track ?? {}).length > 0;
  return hasTrack ? [...routeTiles] : [...routeTiles, first];
}

/** The command that lays the loop a test player draws along the tiles (see lineToDraw). */
export function layLoopCommand(state: GameState, routeTiles: readonly TileCoordinate[], data: GameData = gameData): LayStretchCommand {
  return layStretchCommandFor(planDrawnStretch(state, data, lineToDraw(state, routeTiles)));
}

/**
 * Lays the drawn tiles as one stretch, finished at once (see lineToDraw):
 * the island's first loop or a side loop, which wakes. Fails the test if
 * the railway rules refuse it.
 */
export function layFinishedLoop(state: GameState, routeTiles: readonly TileCoordinate[], data: GameData = gameData): LoopRailway {
  const islandId = requireValue(tileAt(state.map, requireValue(routeTiles[0], 'first tile'))?.islandId, 'island of the track');
  const railway = railwayOfIsland(state, islandId);
  const issueId = issueRailwayIdFor(state);
  const result = layStretch(trackGroundOf(state), railway, lineToDraw(state, routeTiles), data.railway, issueId);
  if (!result.laid) {
    throw new Error(`Test track was refused: ${JSON.stringify(result.refusal)}`);
  }
  finishStretchStep(railway, result.stretch.id, result.stretch.tiles, data.railway, issueId, state.tick);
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
