// The island railway's figures for the interface: how big it is, how much
// it moves, how long things wait, how full the wagons run, the busiest
// stretch, and what slows things down, each with the place to point at.
// Rates use the last whole minute (or the minute so far, early on).

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { simulationConstants } from '../../game-data/simulationConstants';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopStationId } from './loopRailwayState';
import { circuitCount } from './networkMeasures';
import { openJobs } from './openJobs';
import { routeTablesOf } from './routeTables';
import { networkOf } from './trackNetwork';
import { stretchThrough } from './trackStretches';
import { trainActivityOf, type LoopTrainActivityFigures } from './trainActivity';

export type LoopRailwaySlowdown =
  | { readonly kind: 'steepClimb'; readonly tile: TileCoordinate; readonly secondsPerMinute: number }
  | { readonly kind: 'mergeQueue'; readonly tile: TileCoordinate; readonly secondsPerMinute: number }
  | { readonly kind: 'tooFewTrains'; readonly longestWaitSeconds: number } // Work waits long while every train is busy.
  | { readonly kind: 'unservedStation'; readonly stationId: LoopStationId; readonly secondsSinceLastTrain: number };

export interface LoopRailwayFigures {
  readonly trackLengthTiles: number;
  readonly circuitCount: number;
  readonly stationCount: number;
  readonly trainCount: number;
  readonly goodsPerMinute: number;
  readonly passengersPerMinute: number;
  /** Average seconds goods and passengers waited on the platform before being picked up; null before any were. */
  readonly averageWaitSeconds: number | null;
  /** Share (0 to 1) of goods space that ran empty; null before any train ran. */
  readonly emptyGoodsSpaceShare: number | null;
  /** The stretch most trains have run over, with how many; null before any train moved. */
  readonly busiestStretch: { readonly tiles: readonly TileCoordinate[]; readonly passes: number } | null;
  /** Worst first. */
  readonly slowdowns: readonly LoopRailwaySlowdown[];
  readonly trains: readonly LoopTrainActivityFigures[];
}

export function loopRailwayFigures(railway: LoopRailway, settings: LoopRailwaySettings, tick: number): LoopRailwayFigures {
  const tally = railway.tally;
  const network = networkOf(railway);
  const hasWholeMinute = tally.secondsRunning >= 60;
  const perMinute = (lastMinute: number, thisMinute: number) => (hasWholeMinute ? lastMinute : tally.secondsIntoMinute > 0 ? (thisMinute * 60) / tally.secondsIntoMinute : 0);
  return {
    trackLengthTiles: network.tiles.length,
    circuitCount: circuitCount(network),
    stationCount: Object.keys(railway.stations).length,
    trainCount: Object.keys(railway.trains).length,
    goodsPerMinute: perMinute(tally.goodsDeliveredLastMinute, tally.goodsDeliveredThisMinute),
    passengersPerMinute: perMinute(tally.passengersSetDownLastMinute, tally.passengersSetDownThisMinute),
    averageWaitSeconds: tally.unitsPickedUp > 0 ? tally.waitSecondsPickedUp / tally.unitsPickedUp : null,
    emptyGoodsSpaceShare: tally.goodsSpaceUnitSeconds > 0 ? 1 - tally.goodsAboardUnitSeconds / tally.goodsSpaceUnitSeconds : null,
    busiestStretch: busiestStretchOf(railway),
    slowdowns: slowdownsOf(railway, settings, tick),
    trains: Object.values(railway.trains)
      .sort((first, second) => first.id.localeCompare(second.id))
      .map(trainActivityOf),
  };
}

function busiestStretchOf(railway: LoopRailway): LoopRailwayFigures['busiestStretch'] {
  const network = networkOf(railway);
  const busiest = Object.entries(railway.tally.passagesByTileKey)
    .filter(([key]) => network.indexByKey.has(key))
    .sort(([firstKey, first], [secondKey, second]) => second - first || firstKey.localeCompare(secondKey))[0];
  const tile = busiest === undefined ? undefined : network.tiles[network.indexByKey.get(busiest[0]) ?? -1]?.tile;
  const stretch = tile === undefined ? null : stretchThrough(network, tile);
  if (busiest === undefined || stretch === null) {
    return null;
  }
  return { tiles: stretch.map((index) => network.tiles[index]?.tile ?? { column: 0, row: 0 }), passes: busiest[1] };
}

function slowdownsOf(railway: LoopRailway, settings: LoopRailwaySettings, tick: number): LoopRailwaySlowdown[] {
  const tally = railway.tally;
  const minuteShare = tally.secondsRunning >= 60 ? 1 : Math.max(tally.secondsIntoMinute, 1) / 60;
  const hotTiles = (byTile: Record<string, number>, least: number) =>
    Object.entries(byTile)
      .map(([key, seconds]) => ({ tile: railway.track[key]?.tile, secondsPerMinute: seconds / minuteShare }))
      .filter((entry): entry is { tile: TileCoordinate; secondsPerMinute: number } => entry.tile !== undefined && entry.secondsPerMinute >= least);
  const recent = (lastMinute: Record<string, number>, thisMinute: Record<string, number>) => (tally.secondsRunning >= 60 ? lastMinute : thisMinute);
  const slowdowns: (LoopRailwaySlowdown & { readonly weight: number })[] = [
    ...hotTiles(recent(tally.climbSecondsByTileKeyLastMinute, tally.climbSecondsByTileKeyThisMinute), settings.figures.steepClimbSecondsPerMinute).map((entry) => ({ kind: 'steepClimb' as const, ...entry, weight: entry.secondsPerMinute })),
    ...hotTiles(recent(tally.queueSecondsByTileKeyLastMinute, tally.queueSecondsByTileKeyThisMinute), settings.figures.mergeQueueSecondsPerMinute).map((entry) => ({ kind: 'mergeQueue' as const, ...entry, weight: entry.secondsPerMinute })),
  ];
  const jobs = openJobs(railway, routeTablesOf(railway, settings), tick);
  const longestWaitSeconds = jobs.reduce((longest, job) => Math.max(longest, job.waitingSeconds), 0);
  const everyTrainBusy = Object.values(railway.trains).every((train) => train.plan.length > 0);
  if (longestWaitSeconds >= settings.figures.longWaitSeconds && everyTrainBusy) {
    slowdowns.push({ kind: 'tooFewTrains', longestWaitSeconds, weight: longestWaitSeconds });
  }
  for (const station of Object.values(railway.stations).sort((first, second) => first.id.localeCompare(second.id))) {
    const hasWaiting = station.goods.some((lot) => lot.amount > 0) || station.passengers.some((group) => group.count > 0);
    const oldestWaitingTick = Math.min(...station.goods.map((lot) => lot.waitingSinceTick), ...station.passengers.map((group) => group.waitingSinceTick));
    const lastServedTick = Math.max(railway.tally.lastCallTickByStationId[station.id] ?? oldestWaitingTick, oldestWaitingTick);
    const secondsSinceLastTrain = (tick - lastServedTick) / simulationConstants.ticksPerSecond;
    if (hasWaiting && secondsSinceLastTrain >= settings.figures.unservedStationSeconds) {
      slowdowns.push({ kind: 'unservedStation', stationId: station.id, secondsSinceLastTrain, weight: secondsSinceLastTrain });
    }
  }
  return slowdowns.sort((first, second) => second.weight - first.weight).map(({ weight: _weight, ...slowdown }) => slowdown);
}
