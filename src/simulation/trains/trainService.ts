// Whether a railway's trains can carry goods or passengers. Every train may
// call at every station (the network is one-way circuits, so every station
// can be reached from every other), and trains route themselves by supply
// and demand, so what matters is only whether a train with the right
// wagons runs on the island.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { loopTrainCapacity, type LoopRailway, type LoopTrain } from '../loopRailway';

/** Trains on the track (not those still on their way) with room for goods. */
export function goodsTrainsOf(railway: LoopRailway, settings: LoopRailwaySettings): LoopTrain[] {
  return Object.values(railway.trains).filter((train) => loopTrainCapacity(train, settings).goodsUnits > 0);
}

/** Trains on the track with seats for passengers. */
export function passengerTrainsOf(railway: LoopRailway, settings: LoopRailwaySettings): LoopTrain[] {
  return Object.values(railway.trains).filter((train) => loopTrainCapacity(train, settings).seats > 0);
}

/** True if a goods train runs on the railway, so goods left on a platform will be carried on. */
export function hasGoodsService(railway: LoopRailway | undefined, settings: LoopRailwaySettings): boolean {
  return railway !== undefined && goodsTrainsOf(railway, settings).length > 0;
}

/** True if passengers can ride between the two stations: both stand and a passenger train runs. */
export function canRideBetween(railway: LoopRailway | undefined, fromStationId: string, toStationId: string, settings: LoopRailwaySettings): boolean {
  return (
    railway !== undefined &&
    fromStationId !== toStationId &&
    railway.stations[fromStationId] !== undefined &&
    railway.stations[toStationId] !== undefined &&
    passengerTrainsOf(railway, settings).length > 0
  );
}
