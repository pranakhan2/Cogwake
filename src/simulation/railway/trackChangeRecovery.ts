// Keeping every train in a valid place when the track changes under it.
// Laying track never disturbs a train: extending, branching and closing the
// loop only add rails beside or ahead of them. Removing track can: a train
// standing on a removed stretch, or whose train runs onto it, is lifted off
// and set down on the main line at the nearest gap (see trainPlacement),
// standing still and facing the way trains run. If the gaps are too broken
// up, the trains on the main line are packed up from its far end. Removal is
// refused when the trains would not fit at all (see railwayCapacity), so this
// always finds room; should it ever not, the train is taken off the railway
// and reported so its cost can be refunded.

import type { RailwaySettings } from '../../game-data/railway';
import { describeLayout, type RailwayLayout, trackNeighbours } from './railwayLayout';
import type { Railway, Train, TrainId } from './railwayState';
import { trainLengthTiles } from './trainPhysics';
import { freePlacesOnMainLine, markTrain, occupancyOf, type TrackOccupancy } from './trainPlacement';
import { frontTile } from './trainTrail';
import { sameTile, tileKey } from './tileSteps';
import { isFrontOnMainLine } from './turningRound';

export interface TrackChangeOutcome {
  /** Trains lifted off removed track and set down elsewhere. */
  readonly liftedTrainIds: TrainId[];
  /** Trains for which no room was found, taken off the railway. */
  readonly trainsTakenOff: Train[];
}

export function keepTrainsOnTrack(railway: Railway, settings: RailwaySettings): TrackChangeOutcome {
  const layout = describeLayout(railway);
  forgetVanishedPlaces(railway);
  const displaced = Object.values(railway.trains).filter((train) => !isTrailOnTrack(layout, train));
  if (displaced.length === 0) {
    return { liftedTrainIds: [], trainsTakenOff: [] };
  }
  const occupancy = occupancyOf(railway, settings, new Set(displaced.map((train) => train.id)));
  const unplaced = displaced.filter((train) => !setDownNear(railway, train, occupancy, settings));
  const trainsTakenOff = unplaced.length === 0 ? [] : packMainLine(railway, layout, unplaced, settings);
  return { liftedTrainIds: displaced.map((train) => train.id), trainsTakenOff };
}

/** True if every tile under the train has track and each runs on to the next by rails. */
export function isTrailOnTrack(layout: RailwayLayout, train: Train): boolean {
  const tiles = train.trail.tiles;
  const progress = train.trail.frontProgressTiles;
  return (
    tiles.length >= 2 &&
    progress > 0 &&
    progress <= 1 &&
    tiles.every((tile) => layout.trackTileByKey.has(tileKey(tile))) &&
    tiles.every((tile, index) => {
      const next = tiles[index + 1];
      return next === undefined || trackNeighbours(layout, tile).some((neighbour) => sameTile(neighbour, next));
    })
  );
}

/** Clears references to stations and branches that no longer exist. */
function forgetVanishedPlaces(railway: Railway): void {
  for (const train of Object.values(railway.trains)) {
    if (train.activity.kind === 'atStation' && railway.stations[train.activity.stationId] === undefined) {
      train.activity = { kind: 'running' };
    }
    if (train.branchTrip !== null && railway.branches[train.branchTrip.branchId] === undefined) {
      train.branchTrip = null;
    }
  }
}

function setDownNear(railway: Railway, train: Train, occupancy: TrackOccupancy, settings: RailwaySettings): boolean {
  const [place] = freePlacesOnMainLine(railway, train.wagons.length, occupancy, settings, frontTile(train.trail));
  if (place === undefined) {
    return false;
  }
  setDown(train, place, occupancy, settings);
  return true;
}

function setDown(train: Train, trail: Train['trail'], occupancy: TrackOccupancy, settings: RailwaySettings): void {
  train.trail = trail;
  train.activity = { kind: 'running' };
  train.branchTrip = null;
  train.holdReason = null;
  markTrain(occupancy, train.id, trail, trainLengthTiles(train.wagons.length, settings.trains));
}

/** Sets the main line's trains (and the unplaced ones) down again one after another from the far end. */
function packMainLine(railway: Railway, layout: RailwayLayout, unplaced: readonly Train[], settings: RailwaySettings): Train[] {
  const onMainLine = Object.values(railway.trains).filter(
    (train) => !unplaced.includes(train) && isFrontOnMainLine(layout, train) && train.branchTrip === null,
  );
  const toPack = [...onMainLine, ...unplaced];
  const occupancy = occupancyOf(railway, settings, new Set(toPack.map((train) => train.id)));
  const takenOff: Train[] = [];
  for (const train of toPack) {
    const [place] = freePlacesOnMainLine(railway, train.wagons.length, occupancy, settings, null);
    if (place === undefined) {
      takenOff.push(train);
      delete railway.trains[train.id];
    } else {
      setDown(train, place, occupancy, settings);
    }
  }
  return takenOff;
}
