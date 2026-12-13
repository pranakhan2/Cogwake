// The railway panel's live figures for one island, from the railway's own
// figures (loopRailwayFigures): track, circuits, stations and trains, goods
// and passengers moved a minute, how long things wait, how full the wagons
// run, what slows things down, and what waits at each station. A figure
// about how the railway is doing, never a score.

import type { GameData, ResourceAmounts } from '../../game-data';
import {
  goodsAtStation,
  hasGoodsService,
  loopRailwayFigures,
  type GameState,
  type IslandId,
  type LoopRailway,
  type LoopRailwayFigures,
  type LoopStationId,
  type LoopTrain,
} from '../../simulation';
import { stationName } from './names';

export interface StationFigures {
  readonly stationId: LoopStationId;
  readonly name: string;
  /** Goods in the yard and on the platform waiting for a train. */
  readonly waiting: ResourceAmounts;
  readonly passengersWaiting: number;
  readonly hasTrainService: boolean;
}

export interface RailwayFigures {
  readonly railway: LoopRailway;
  readonly figures: LoopRailwayFigures;
  readonly stations: readonly StationFigures[];
  /** Trains on the track, then those still on their way to it. */
  readonly trains: readonly LoopTrain[];
}

export function railwayOf(state: GameState, islandId: IslandId): LoopRailway | null {
  return state.railways[islandId] ?? null;
}

/** True once the island has track in service or being built. */
export function hasTrack(railway: LoopRailway | null): railway is LoopRailway {
  return railway !== null && (Object.keys(railway.track).length > 0 || Object.keys(railway.unfinishedCircuits).length > 0);
}

export function railwayFiguresOf(state: GameState, data: GameData, railway: LoopRailway): RailwayFigures {
  const hasService = hasGoodsService(railway, data.railway);
  return {
    railway,
    figures: loopRailwayFigures(railway, data.railway, state.tick),
    stations: Object.values(railway.stations).map((station) => ({
      stationId: station.id,
      name: stationName(state, station.id),
      waiting: goodsAtStation(station),
      passengersWaiting: station.passengers.reduce((total, group) => total + group.count, 0),
      hasTrainService: hasService,
    })),
    trains: [...Object.values(railway.trains), ...railway.trainsOnTheWay.map((delivery) => delivery.train)],
  };
}

/** A plain track tile to stand for the whole railway, so a tile selection can open its panel. */
export function railwayPanelTile(railway: LoopRailway): { readonly column: number; readonly row: number } | null {
  const stationKeys = new Set(Object.values(railway.stations).map((station) => `${station.tile.column},${station.tile.row}`));
  const tiles = Object.values(railway.track).map((trackTile) => trackTile.tile);
  const plain = tiles.find((tile) => !stationKeys.has(`${tile.column},${tile.row}`));
  return plain ?? tiles[0] ?? Object.values(railway.unfinishedCircuits)[0]?.tiles[0]?.tile ?? null;
}
