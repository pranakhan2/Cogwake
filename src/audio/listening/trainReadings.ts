// The one place sound reads trains out of the GameState. The railway is
// about to be redesigned; when its state changes shape, only this adapter
// needs to follow. Everything else in src/audio sees trains as readings.

import type { GameData } from '../../game-data';
import type { GameState, TileCoordinate, WorldPosition } from '../../simulation';
import { heightLevelAt } from '../../simulation/terrain';

export interface TrainReading {
  readonly id: string;
  /** Where the front of the train is, in tile units. */
  readonly front: WorldPosition;
  /** Total distance run; its change between ticks is the train's speed. */
  readonly odometerTiles: number;
  /** The station it stands at, or null while running. */
  readonly stationId: string | null;
  /** Goods and passengers aboard, counted together: a change at a station is loading. */
  readonly loadUnits: number;
  /** The front is heading up a slope: the engine labours. */
  readonly isClimbing: boolean;
}

export function readTrains(state: GameState): TrainReading[] {
  const readings: TrainReading[] = [];
  for (const railway of Object.values(state.railways)) {
    for (const train of Object.values(railway.trains)) {
      const ahead = train.trail.tiles[0];
      const behind = train.trail.tiles[1] ?? ahead;
      if (ahead === undefined || behind === undefined) {
        continue;
      }
      readings.push({
        id: train.id,
        front: between(behind, ahead, train.trail.frontProgressTiles),
        odometerTiles: train.odometerTiles,
        stationId: train.activity.kind === 'atStation' ? train.activity.stationId : null,
        loadUnits: train.cargo.reduce((total, load) => total + load.amount, 0) + train.passengerWorkerIds.length,
        isClimbing: heightLevelAt(state.heights, ahead) > heightLevelAt(state.heights, behind),
      });
    }
  }
  return readings;
}

function between(from: TileCoordinate, to: TileCoordinate, share: number): WorldPosition {
  return { column: from.column + (to.column - from.column) * share, row: from.row + (to.row - from.row) * share };
}

/** A train's flat-out speed in tiles per game second, the speed its chuffs and roll are measured against. */
export function fullTrainSpeedTilesPerSecond(gameData: GameData): number {
  return gameData.railway.trains.flatSpeedTilesPerSecond;
}
