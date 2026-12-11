// Travel time between two stations the way trains run, for pricing a ride in
// workers' journey planning. Assumes a train running on its own.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { describeLayout, type RailwayLayout, trackNeighbours, upstreamMainNeighbour } from './railwayLayout';
import { soloOptions, type TrainForTiming } from './railwayQueries';
import type { MainLineDirection, Railway, RailwayStationId } from './railwayState';
import { soloRunFrom, type SoloStep } from './soloRun';
import { tileKey } from './tileSteps';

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
