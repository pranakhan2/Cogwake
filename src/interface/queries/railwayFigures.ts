// The railway panel's live figures for one island, gathered from the
// simulation's railway queries: the track, the loop, lap time, goods and
// passengers moved a minute, the stiffest climb, and what waits at each
// station. A figure about how the railway is doing, never a score.

import type { GameData, ResourceAmounts } from '../../game-data';
import {
  lapSeconds,
  railwayThroughput,
  referenceTrainForTiming,
  slowestClimb,
  stationHasTrainService,
  timingForTrain,
  trackSummary,
  type Climb,
  type GameState,
  type IslandId,
  type Railway,
  type RailwayStationId,
  type RailwayThroughput,
  type Train,
  type TrackSummary,
} from '../../simulation';
import { stationName } from './names';

export interface StationFigures {
  readonly stationId: RailwayStationId;
  readonly name: string;
  readonly waiting: ResourceAmounts;
  readonly hasTrainService: boolean;
}

export interface RailwayFigures {
  readonly railway: Railway;
  readonly summary: TrackSummary;
  /** A lap of the loop, or a round trip of an open line, for the first train (or a reference train before there is one). */
  readonly lapSeconds: number | null;
  readonly throughput: RailwayThroughput;
  readonly slowestClimb: Climb | null;
  readonly stations: readonly StationFigures[];
  readonly trains: readonly Train[];
}

export function railwayOf(state: GameState, islandId: IslandId): Railway | null {
  return state.railways[islandId] ?? null;
}

export function hasTrack(railway: Railway | null): railway is Railway {
  return railway !== null && railway.mainLine.tiles.length > 0;
}

export function railwayFiguresOf(state: GameState, data: GameData, railway: Railway): RailwayFigures {
  const trains = Object.values(railway.trains);
  const [firstTrain] = trains;
  const timing = firstTrain === undefined ? referenceTrainForTiming(data.railway) : timingForTrain(firstTrain, data.railway);
  return {
    railway,
    summary: trackSummary(railway, data.railway),
    lapSeconds: lapSeconds(railway, timing, data.railway),
    throughput: railwayThroughput(railway, data.railway),
    slowestClimb: slowestClimb(railway, timing, data.railway),
    stations: Object.values(railway.stations).map((station) => ({
      stationId: station.id,
      name: stationName(state, station.id),
      waiting: station.storage,
      hasTrainService: stationHasTrainService(railway, station.id),
    })),
    trains,
  };
}

/** A plain track tile to stand for the whole railway, so a tile selection can open its panel. */
export function railwayPanelTile(railway: Railway): { readonly column: number; readonly row: number } | null {
  const stationKeys = new Set(Object.values(railway.stations).map((station) => `${station.tile.column},${station.tile.row}`));
  const plain = railway.mainLine.tiles.find((trackTile) => !stationKeys.has(`${trackTile.tile.column},${trackTile.tile.row}`));
  return plain?.tile ?? railway.mainLine.tiles[0]?.tile ?? null;
}
