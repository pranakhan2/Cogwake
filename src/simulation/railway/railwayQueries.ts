// Questions the rest of the game asks about a railway: lap time and section
// times for a train of a given weight, which stations a train reaches next
// and in what order, and the travel time between two stations. All assume a
// train running on its own; waiting behind other trains is not counted.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { describeLayout, type RailwayLayout, trackNeighbours, upstreamMainNeighbour } from './railwayLayout';
import type { MainLineDirection, Railway, RailwayStationId, Train, TrainId } from './railwayState';
import { secondsOfSteps, soloCircuit, soloRunFrom, type SoloRunOptions, type SoloStep } from './soloRun';
import { emptyTrainWeightTonnes, stepSpeedTilesPerSecond, trainLengthTiles, trainWeightTonnes } from './trainPhysics';
import { tileKey } from './tileSteps';

/** The train a timing is for. */
export interface TrainForTiming {
  readonly wagonCount: number;
  readonly weightTonnes: number;
  readonly servesBranches: boolean;
  readonly skippedStationIds: readonly RailwayStationId[];
}

/** A locomotive with the reference number of empty goods wagons, serving branches: what route previews quote. */
export function referenceTrainForTiming(settings: RailwaySettings): TrainForTiming {
  const wagons = new Array(settings.trains.referenceWagonCount).fill('goodsWagon' as const);
  return {
    wagonCount: wagons.length,
    weightTonnes: emptyTrainWeightTonnes(wagons, settings),
    servesBranches: true,
    skippedStationIds: [],
  };
}

export function timingForTrain(train: Train, settings: RailwaySettings): TrainForTiming {
  return {
    wagonCount: train.wagons.length,
    weightTonnes: trainWeightTonnes(train, settings),
    servesBranches: train.overrides.servesBranches,
    skippedStationIds: train.overrides.skippedStationIds,
  };
}

function soloOptions(timing: TrainForTiming, settings: RailwaySettings): SoloRunOptions {
  return {
    trainLengthTiles: trainLengthTiles(timing.wagonCount, settings.trains),
    weightTonnes: timing.weightTonnes,
    servesBranches: timing.servesBranches,
    skippedStationIds: timing.skippedStationIds,
  };
}

/** Seconds for one lap of a loop, or one round trip of an open line, stops included; null if no train can run. */
export function lapSeconds(
  railway: Railway,
  timing: TrainForTiming,
  settings: RailwaySettings,
  includeStationStops = true,
): number | null {
  const steps = soloCircuit(describeLayout(railway), soloOptions(timing, settings), settings);
  return steps.length === 0 ? null : secondsOfSteps(steps, settings, includeStationStops);
}

export interface SectionTime {
  /** The station the section starts from; null for the start of the circuit before the first call. */
  readonly fromStationId: RailwayStationId | null;
  readonly toStationId: RailwayStationId;
  readonly lengthTiles: number;
  /** Running time, without standing at either station. */
  readonly seconds: number;
}

/** The circuit cut into sections between consecutive station calls, in running order. */
export function sectionTimes(railway: Railway, timing: TrainForTiming, settings: RailwaySettings): SectionTime[] {
  const steps = soloCircuit(describeLayout(railway), soloOptions(timing, settings), settings);
  const sections: SectionTime[] = [];
  let fromStationId: RailwayStationId | null = null;
  let lengthTiles = 0;
  let seconds = 0;
  for (const step of steps) {
    lengthTiles += 1;
    seconds += step.seconds;
    if (step.callsAt !== null) {
      sections.push({ fromStationId, toStationId: step.callsAt, lengthTiles, seconds });
      fromStationId = step.callsAt;
      lengthTiles = 0;
      seconds = 0;
    }
  }
  return joinWrapAroundSection(sections, lengthTiles, seconds);
}

/** The part of the circuit before the first call belongs to the section from the last call. */
function joinWrapAroundSection(sections: SectionTime[], leftoverTiles: number, leftoverSeconds: number): SectionTime[] {
  const first = sections[0];
  const last = sections[sections.length - 1];
  if (first === undefined || last === undefined || first.fromStationId !== null) {
    return sections;
  }
  return [
    { ...first, fromStationId: last.toStationId, lengthTiles: first.lengthTiles + leftoverTiles, seconds: first.seconds + leftoverSeconds },
    ...sections.slice(1),
  ];
}

export interface StationCall {
  readonly stationId: RailwayStationId;
  readonly distanceTiles: number;
  /** From now until the train arrives there, standing at the stations before it included. */
  readonly secondsUntilArrival: number;
}

/**
 * The stations a train will call at next, in order, over one full circuit
 * from where it is: round the loop, or to the end of an open line and back,
 * with the branches it would visit. Cargo and passenger planning use this.
 */
export function stationsAhead(railway: Railway, trainId: TrainId, settings: RailwaySettings): StationCall[] {
  const train = railway.trains[trainId];
  const layout = describeLayout(railway);
  const headingInto = train === undefined ? undefined : layout.trackTileByKey.get(tileKey(train.trail.tiles[0] ?? { column: -1, row: -1 }));
  const comingFrom = train === undefined ? undefined : layout.trackTileByKey.get(tileKey(train.trail.tiles[1] ?? { column: -1, row: -1 }));
  if (train === undefined || headingInto === undefined || comingFrom === undefined) {
    return [];
  }
  const timing = timingForTrain(train, settings);
  const options = soloOptions(timing, settings);
  const circuitSteps = soloCircuit(layout, options, settings).length;
  const steps = soloRunFrom(
    layout,
    { tile: headingInto.tile, previous: comingFrom.tile, direction: railway.mainLineDirection, runBackTiles: 0 },
    options,
    settings,
    (_reached, _cameFrom, stepsTaken) => stepsTaken >= circuitSteps,
  );
  const tilesToFirstCentre = 1 - train.trail.frontProgressTiles;
  const firstStation = layout.stationByKey.get(tileKey(headingInto.tile));
  const callsFirstTile =
    tilesToFirstCentre > 1e-9 && firstStation !== undefined && !timing.skippedStationIds.includes(firstStation.id);
  const firstStep: SoloStep = {
    from: comingFrom,
    to: headingInto,
    turnedRoundFirst: false,
    seconds: tilesToFirstCentre / stepSpeedTilesPerSecond(comingFrom, headingInto, timing.weightTonnes, settings.trains),
    callsAt: callsFirstTile ? firstStation.id : null,
  };
  return callsAlong([firstStep, ...steps], settings, train.trail.frontProgressTiles);
}

/** Calls along the steps; the first step is already `alreadyCoveredTiles` done (its seconds are for the rest). */
function callsAlong(steps: readonly SoloStep[], settings: RailwaySettings, alreadyCoveredTiles: number): StationCall[] {
  const calls: StationCall[] = [];
  let distanceTiles = -alreadyCoveredTiles;
  let seconds = 0;
  for (const step of steps) {
    distanceTiles += 1;
    seconds += step.seconds;
    if (step.callsAt !== null) {
      calls.push({ stationId: step.callsAt, distanceTiles, secondsUntilArrival: seconds });
      seconds += settings.trains.stationDwellSeconds;
    }
  }
  return calls;
}

export interface StationToStation {
  readonly seconds: number;
  readonly distanceTiles: number;
  /** Stations called at on the way, not counting either end. */
  readonly stopsBetween: number;
}

/**
 * Running time from one station to another the way trains go, standing at
 * the stations between included. On an open line, or from a branch, the
 * quicker way is taken. Null if no train can get there.
 */
export function travelBetweenStations(
  railway: Railway,
  fromStationId: RailwayStationId,
  toStationId: RailwayStationId,
  timing: TrainForTiming,
  settings: RailwaySettings,
): StationToStation | null {
  const from = railway.stations[fromStationId];
  if (from === undefined || railway.stations[toStationId] === undefined || fromStationId === toStationId) {
    return null;
  }
  const layout = describeLayout(railway);
  const options = soloOptions({ ...timing, skippedStationIds: timing.skippedStationIds.filter((id) => id !== toStationId) }, settings);
  const journeys = startingHeadings(layout, from.tile).map((start) => {
    const steps = soloRunFrom(layout, { ...start, runBackTiles: 0 }, options, settings, (reached) => tileKey(reached) === tileKey(railway.stations[toStationId]?.tile ?? from.tile));
    const arrives = steps[steps.length - 1]?.callsAt === toStationId;
    return arrives ? summariseJourney(steps, settings) : null;
  });
  return journeys.reduce<StationToStation | null>(
    (quickest, journey) => (journey !== null && (quickest === null || journey.seconds < quickest.seconds) ? journey : quickest),
    null,
  );
}

function summariseJourney(steps: readonly SoloStep[], settings: RailwaySettings): StationToStation {
  const stopsBetween = steps.slice(0, -1).filter((step) => step.callsAt !== null).length;
  const runningSeconds = steps.reduce((total, step) => total + step.seconds, 0);
  return { seconds: runningSeconds + stopsBetween * settings.trains.stationDwellSeconds, distanceTiles: steps.length, stopsBetween };
}

/** The ways a train may leave a station tile: on a loop's main line only with the traffic. */
function startingHeadings(
  layout: RailwayLayout,
  tile: TileCoordinate,
): { tile: TileCoordinate; previous: TileCoordinate | null; direction: MainLineDirection }[] {
  const railway = layout.railway;
  const place = layout.placeByKey.get(tileKey(tile));
  if (place?.line === 'main' && railway.mainLine.isLoop) {
    return [{ tile, previous: upstreamMainNeighbour(railway, place.index), direction: railway.mainLineDirection }];
  }
  const neighbours = trackNeighbours(layout, tile);
  const headings = neighbours.map((previous) => {
    const previousPlace = layout.placeByKey.get(tileKey(previous));
    const comesAlongOrder = place?.line === 'main' && previousPlace?.line === 'main' && previousPlace.index < place.index;
    const direction: MainLineDirection =
      place?.line === 'main' ? (comesAlongOrder ? 'alongTileOrder' : 'againstTileOrder') : railway.mainLineDirection;
    return { tile, previous, direction };
  });
  return neighbours.length === 1 ? [...headings, { tile, previous: null, direction: railway.mainLineDirection }] : headings;
}
