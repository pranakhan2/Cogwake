// Railway system: runs every island's railway for one tick (the railway
// module moves the trains, keeping their distance and calling at stations;
// see railway/trainMovement) and handles what happens at the stations:
//
// - when a train arrives: it unloads the goods bound for the station onto
//   the platform and sets down passengers riding there (see trainCargo,
//   trainPassengers);
// - every tick it stands at a station: workers waiting there for a station
//   it calls at board;
// - just before it leaves: it loads goods for the stations ahead.
//
// Passengers aboard are moved with the train. Trains run only on finished
// track: works add each stretch to the railway as it is built.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { placementBehindFront } from '../railway/carPlacement';
import { describeLayout } from '../railway/railwayLayout';
import { stationsAhead } from '../railway/railwayQueries';
import type { Railway, RailwayStationId, Train } from '../railway/railwayState';
import { advanceRailway } from '../railway/trainMovement';
import type { CartView } from '../roads/cartReach';
import { secondsPerTick } from '../SimulationSystem';
import { cartViewOf } from '../travel/travelNetwork';
import { loadCargoAt, unloadCargoAt } from './trainCargo';
import { boardWaitingPassengers, carryPassengersWith, setDownPassengersAt } from './trainPassengers';

export function advanceRailways(state: GameState, data: GameData): void {
  let view: CartView | null = null;
  const cartView = () => {
    view = view ?? cartViewOf(state, data);
    return view;
  };
  for (const railway of Object.values(state.railways)) {
    advanceOneRailway(state, data, railway, cartView);
  }
}

function advanceOneRailway(state: GameState, data: GameData, railway: Railway, cartView: () => CartView): void {
  const events = advanceRailway(railway, data.railway, secondsPerTick(data));
  const aheadByTrain = new Map<string, RailwayStationId[]>();
  const stationIdsAhead = (train: Train) => {
    const known = aheadByTrain.get(train.id);
    if (known !== undefined) {
      return known;
    }
    const ahead = [...new Set(stationsAhead(railway, train.id, data.railway).map((call) => call.stationId))];
    aheadByTrain.set(train.id, ahead);
    return ahead;
  };
  for (const event of events) {
    const train = railway.trains[event.trainId];
    const station = railway.stations[event.stationId];
    if (train === undefined || station === undefined) {
      continue;
    }
    if (event.kind === 'trainArrived') {
      if (railway.mainLine.isLoop) {
        state.statistics.trainCallsAroundLoops += 1;
      }
      unloadCargoAt(state, data, railway, train, station);
      setDownPassengersAt(state, data, railway, train, station);
    } else {
      loadCargoAt(state, data, cartView(), train, station, stationIdsAhead(train));
    }
  }
  for (const train of Object.values(railway.trains)) {
    if (train.activity.kind === 'atStation') {
      boardWaitingPassengers(state, data, railway, train, train.activity.stationId, () => stationIdsAhead(train));
    }
  }
  movePassengersWithTrains(state, railway);
}

function movePassengersWithTrains(state: GameState, railway: Railway): void {
  const carrying = Object.values(railway.trains).filter((train) => train.passengerWorkerIds.length > 0);
  if (carrying.length === 0) {
    return;
  }
  const layout = describeLayout(railway);
  for (const train of carrying) {
    carryPassengersWith(state, train, placementBehindFront(layout, train, 0).position);
  }
}
