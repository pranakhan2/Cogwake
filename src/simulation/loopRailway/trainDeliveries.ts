// Setting trains down on the track. A train bought, or lifted off track
// taken up, goes to the nearest clear place (trainPlacement); with none just
// now it waits on its way and comes on at the first gap, tried every tick
// in the order the trains were sent. Trains on their way already count
// towards the network's trains (trainCapacity), so a gap always means room.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { LoopRailway, LoopTrain } from './loopRailwayState';
import { holdingOf, markHeld, type TrackHolding } from './trackHolding';
import { networkOf } from './trackNetwork';
import { freePlacesOnNetwork } from './trainPlacement';

/** Puts the train on the track standing still near `nearTile`, or on its way if there is no clear place; true if set down. */
export function setDownOrSend(railway: LoopRailway, train: LoopTrain, nearTile: TileCoordinate | null, settings: LoopRailwaySettings, holding: TrackHolding = holdingOf(railway, settings)): boolean {
  const [trail] = freePlacesOnNetwork(networkOf(railway), train.wagons.length, holding, settings, nearTile);
  if (trail === undefined) {
    Object.assign(train, standingStill(train), { trail: { tiles: [], frontProgressTiles: 1 } });
    railway.trainsOnTheWay.push({ train, nearTile });
    return false;
  }
  Object.assign(train, standingStill(train), { trail });
  railway.trains[train.id] = train;
  markHeld(holding, train, settings);
  return true;
}

/** Sets down every train on its way that now has a clear place, in turn; reports each. */
export function deliverTrainsOnTheWay(railway: LoopRailway, settings: LoopRailwaySettings, holding: TrackHolding, events: LoopRailwayEvent[]): void {
  if (railway.trainsOnTheWay.length === 0) {
    return;
  }
  const network = networkOf(railway);
  railway.trainsOnTheWay = railway.trainsOnTheWay.filter(({ train, nearTile }) => {
    const [trail] = freePlacesOnNetwork(network, train.wagons.length, holding, settings, nearTile);
    if (trail === undefined) {
      return true;
    }
    Object.assign(train, standingStill(train), { trail });
    railway.trains[train.id] = train;
    markHeld(holding, train, settings);
    events.push({ kind: 'trainDelivered', trainId: train.id });
    return false;
  });
}

/** A train set down afresh: standing, holding nothing ahead, with no round of work. */
function standingStill(train: LoopTrain): Partial<LoopTrain> {
  const fresh: Partial<LoopTrain> = { reservedTiles: [], speedTilesPerSecond: 0, activity: { kind: 'running' }, plan: [], waitingSinceTick: null, holdReason: null };
  return train.id === '' ? {} : fresh;
}
