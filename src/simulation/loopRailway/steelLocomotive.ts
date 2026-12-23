// The steel locomotive: fitted to a train in place of its ordinary engine, it
// pulls more wagons and climbs faster. A train longer than any ordinary one
// needs more plain track at every platform, or it would stand across a
// junction. So it is made that long only where every station has the room,
// and while it runs, new stations, junctions and circuits are held to its
// length (stationStretchTiles). Room for it on the railway as a whole is
// checked like any other train's (trainCapacity counts its wagons).

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { tileKey } from '../railway/tileSteps';
import type { LoopRailway, LoopTrain } from './loopRailwayState';
import { stretchHoldsStation } from './plainStretches';
import { networkOf } from './trackNetwork';

/** Most wagons the train's locomotive may pull. */
export function mostWagonsFor(train: Pick<LoopTrain, 'hasSteelLocomotive'>, settings: LoopRailwaySettings): number {
  const trains = settings.track.trains;
  return train.hasSteelLocomotive === true ? trains.steelLocomotive.maximumWagons : trains.maximumWagons;
}

/** Whether a train of this many wagons, standing at any open station, stays clear of every junction. */
export function platformsHoldTrain(railway: LoopRailway, wagonCount: number, settings: LoopRailwaySettings): boolean {
  if (wagonCount <= settings.track.trains.maximumWagons) {
    return true; // Every station has room for the longest ordinary train.
  }
  const network = networkOf(railway);
  return Object.values(railway.stations).every((station) => stretchHoldsStation(network, network.indexByKey.get(tileKey(station.tile)) ?? -1, settings, [wagonCount]));
}

/** Swaps the train's engine for a steel one where it stands; the train is no longer or shorter for it. False if it has one already. */
export function fitSteelLocomotive(train: LoopTrain): boolean {
  if (train.hasSteelLocomotive === true) {
    return false;
  }
  train.hasSteelLocomotive = true;
  return true;
}
