// Live figures for the railway panel. The game shows how a railway is doing,
// never a score: lap time, the slowest climb and where it is, how much track
// there is and what it cost, the bridges, how each train spends its time,
// and goods and passengers moved per minute with how much wagon space runs empty.

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { cargoAboardUnits, cargoCapacityOf } from './cargoInterface';
import { allTrackTiles, describeLayout } from './railwayLayout';
import { type TrainForTiming } from './railwayQueries';
import type { Railway, Train, TrackTile } from './railwayState';
import { soloCircuit } from './soloRun';
import { costOf } from './trackPlanning';
import { trainLengthTiles } from './trainPhysics';
import { tileKey, areEdgeNeighbours } from './tileSteps';

export interface TrackSummary {
  readonly trackLengthTiles: number;
  readonly mainLineTiles: number;
  readonly isLoop: boolean;
  readonly branchCount: number;
  readonly stationCount: number;
  /** What all the track laid so far cost (stations and trains not included). */
  readonly trackCost: ResourceAmounts;
  readonly bridges: readonly { readonly tiles: readonly TileCoordinate[]; readonly spanTiles: number }[];
}

export function trackSummary(railway: Railway, settings: RailwaySettings): TrackSummary {
  const trackTiles = allTrackTiles(railway);
  return {
    trackLengthTiles: trackTiles.length,
    mainLineTiles: railway.mainLine.tiles.length,
    isLoop: railway.mainLine.isLoop,
    branchCount: Object.keys(railway.branches).length,
    stationCount: Object.keys(railway.stations).length,
    trackCost: costOf(trackTiles, settings),
    bridges: bridgeRuns(railway),
  };
}

/** Runs of bridge tiles along the main line and each branch. */
function bridgeRuns(railway: Railway): { tiles: TileCoordinate[]; spanTiles: number }[] {
  const lines = [railway.mainLine.tiles, ...Object.values(railway.branches).map((branch) => branch.tiles)];
  const runs: { tiles: TileCoordinate[]; spanTiles: number }[] = [];
  for (const line of lines) {
    let current: TileCoordinate[] = [];
    for (const trackTile of [...line, null]) {
      const continues = trackTile !== null && trackTile.isBridge && (current.length === 0 || areEdgeNeighbours(current[current.length - 1] ?? trackTile.tile, trackTile.tile));
      if (continues) {
        current.push(trackTile.tile);
      } else if (current.length > 0) {
        runs.push({ tiles: current, spanTiles: current.length });
        current = trackTile !== null && trackTile.isBridge ? [trackTile.tile] : [];
      }
    }
  }
  return runs;
}

export interface Climb {
  readonly fromTile: TileCoordinate;
  readonly toTile: TileCoordinate;
  readonly climbLevels: number;
  readonly lengthTiles: number;
  readonly seconds: number;
}

/** The uphill stretch of a circuit that takes this train longest, or null if its circuit never climbs. */
export function slowestClimb(railway: Railway, timing: TrainForTiming, settings: RailwaySettings): Climb | null {
  const steps = soloCircuit(
    describeLayout(railway),
    { trainLengthTiles: trainLengthTiles(timing.wagonCount, settings.trains), weightTonnes: timing.weightTonnes, servesBranches: timing.servesBranches, skippedStationIds: timing.skippedStationIds },
    settings,
  );
  let slowest: Climb | null = null;
  let current: { from: TrackTile; to: TrackTile; lengthTiles: number; seconds: number } | null = null;
  const finishClimb = () => {
    if (current !== null && (slowest === null || current.seconds > slowest.seconds)) {
      slowest = { fromTile: current.from.tile, toTile: current.to.tile, climbLevels: current.to.railLevel - current.from.railLevel, lengthTiles: current.lengthTiles, seconds: current.seconds };
    }
    current = null;
  };
  for (const step of steps) {
    if (step.to.railLevel > step.from.railLevel && !step.turnedRoundFirst) {
      current = current === null
        ? { from: step.from, to: step.to, lengthTiles: 1, seconds: step.seconds }
        : { ...current, to: step.to, lengthTiles: current.lengthTiles + 1, seconds: current.seconds + step.seconds };
    } else if (step.to.railLevel < step.from.railLevel || step.turnedRoundFirst) {
      finishClimb();
    }
  }
  finishClimb();
  return slowest;
}

export interface TrainTimeShares {
  readonly moving: number;
  readonly atStations: number;
  readonly behindAnotherTrain: number;
  readonly atJunctions: number;
  readonly atEndOfLine: number;
}

/** How a train has spent its time, as shares adding up to one (all zero for a train that has not run yet). */
export function trainTimeShares(train: Train): TrainTimeShares {
  const spent = train.timeSpent;
  const total = spent.movingSeconds + spent.atStationSeconds + spent.behindTrainSeconds + spent.atJunctionSeconds + spent.atEndOfLineSeconds;
  const share = (seconds: number) => (total === 0 ? 0 : seconds / total);
  return {
    moving: share(spent.movingSeconds),
    atStations: share(spent.atStationSeconds),
    behindAnotherTrain: share(spent.behindTrainSeconds),
    atJunctions: share(spent.atJunctionSeconds),
    atEndOfLine: share(spent.atEndOfLineSeconds),
  };
}

export interface RailwayThroughput {
  /** Over the last full minute, or the minute so far, scaled to a minute, before a full minute has passed. */
  readonly cargoUnitsPerMinute: number;
  readonly passengersPerMinute: number;
  /** Goods space running empty right now, in units, across all trains. */
  readonly idleCargoCapacityUnits: number;
  /** Share of goods space that has run empty since the railway opened. */
  readonly idleCargoCapacityShare: number;
}

export function railwayThroughput(railway: Railway, settings: RailwaySettings): RailwayThroughput {
  const tally = railway.tally;
  const hasFullMinute = tally.secondsRunning >= 60;
  const perMinute = (lastMinute: number, thisMinute: number) =>
    hasFullMinute ? lastMinute : tally.secondsIntoMinute > 0 ? (thisMinute * 60) / tally.secondsIntoMinute : 0;
  const idleNow = Object.values(railway.trains).reduce((total, train) => total + Math.max(0, cargoCapacityOf(train, settings) - cargoAboardUnits(train)), 0);
  return {
    cargoUnitsPerMinute: perMinute(tally.cargoUnitsDeliveredLastMinute, tally.cargoUnitsDeliveredThisMinute),
    passengersPerMinute: perMinute(tally.passengersSetDownLastMinute, tally.passengersSetDownThisMinute),
    idleCargoCapacityUnits: idleNow,
    idleCargoCapacityShare: tally.cargoCapacityUnitSeconds === 0 ? 0 : 1 - tally.cargoAboardUnitSeconds / tally.cargoCapacityUnitSeconds,
  };
}

/** Lookup used by the panel to name where a station or climb is: the track tile record for a tile. */
export function trackTileAt(railway: Railway, tile: TileCoordinate): TrackTile | null {
  return describeLayout(railway).trackTileByKey.get(tileKey(tile)) ?? null;
}
