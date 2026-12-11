// Railways put straight into a test GameState, finished at once, through the
// railway module's own rules (no payment, no works): straight track, stations
// on it and trains. Also a helper that finishes every works under way.

import { gameData, type GameData, type WagonKind } from '../../src/game-data';
import type { GameState, Railway, RailwayStation, TileCoordinate, Train } from '../../src/simulation/GameState';
import { layTrack } from '../../src/simulation/railway/layTrack';
import { placeStation } from '../../src/simulation/railway/stations';
import { buyTrain } from '../../src/simulation/railway/trainPurchase';
import { trackGroundOf } from '../../src/simulation/works/worksGround';
import { advanceWorks, issueRailwayIdFor } from '../../src/simulation/works/worksSystem';
import { tileAt } from '../../src/simulation/world/tileMap';
import { requireValue } from './testWorld';

/** The tiles of a straight run along a row or a column, both ends included. */
export function straightRun(from: TileCoordinate, to: TileCoordinate): TileCoordinate[] {
  const length = Math.max(Math.abs(to.column - from.column), Math.abs(to.row - from.row));
  const stepColumn = Math.sign(to.column - from.column);
  const stepRow = Math.sign(to.row - from.row);
  return Array.from({ length: length + 1 }, (_unused, index) => ({ column: from.column + index * stepColumn, row: from.row + index * stepRow }));
}

/** Lays the drawn route as finished track; fails the test if the railway rules refuse it. */
export function layFinishedTrack(state: GameState, route: readonly TileCoordinate[], data: GameData = gameData): Railway {
  const result = layTrack(trackGroundOf(state), state.railways, route, data.railway, issueRailwayIdFor(state));
  if (!result.laid) {
    throw new Error(`Test track was refused: ${JSON.stringify(result.refusal)}`);
  }
  return result.railway;
}

export function addStation(state: GameState, tile: TileCoordinate, data: GameData = gameData): RailwayStation {
  const islandId = requireValue(tileAt(state.map, tile)?.islandId, 'island of the station');
  const railway = requireValue(state.railways[islandId], 'railway');
  const result = placeStation(railway, tile, data.railway, issueRailwayIdFor(state));
  if (!result.placed) {
    throw new Error(`Test station was refused: ${result.refusal}`);
  }
  return result.station;
}

export function addTrain(state: GameState, railway: Railway, wagons: readonly WagonKind[], nearTile: TileCoordinate | null = null, data: GameData = gameData): Train {
  const result = buyTrain(railway, wagons, data.railway, issueRailwayIdFor(state), nearTile);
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
