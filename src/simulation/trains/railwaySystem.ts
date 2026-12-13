// Railway system: runs every island's loop railway for one tick. The
// railway module moves the trains, gives them work and carries out their
// calls (docs/LOOP_RAILWAY.md); this system hands it what waits for trains
// and deals with what they did:
//
// - goods set down at the station they were bound for go into its yard,
//   for carts to take on (see platformExchange for what goes back out);
// - passengers boarding start riding and those set down carry on with
//   their journey (see trainPassengers);
// - the running totals milestones count are kept.
//
// Trains run only on finished circuits: works add each circuit to the
// railway when its last step is built.

import type { GameData } from '../../game-data';
import { amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { advanceLoopRailway, type LoopRailway, type LoopRailwayEvent } from '../loopRailway';
import type { CartView } from '../roads/cartReach';
import { cartViewOf } from '../travel/travelNetwork';
import { issueRailwayIdFor } from './islandRailways';
import { exchangeAtPlatforms } from './platformExchange';
import { boardPassengers, carryPassengersWithTrains, clearStalePassengers, setDownPassengers } from './trainPassengers';

export function advanceRailways(state: GameState, data: GameData): void {
  let view: CartView | null = null;
  for (const railway of Object.values(state.railways)) {
    clearStalePassengers(state, railway);
    const events = advanceLoopRailway(railway, data.railway, state.tick, issueRailwayIdFor(state));
    events.forEach((event) => handleRailwayEvent(state, data, railway, event));
    if (Object.keys(railway.stations).length > 0) {
      view = view ?? cartViewOf(state, data);
      exchangeAtPlatforms(state, data, view, railway);
    }
    carryPassengersWithTrains(state, data, railway);
  }
}

/** What the rest of the game does about one thing that happened on the railway. */
export function handleRailwayEvent(state: GameState, data: GameData, railway: LoopRailway, event: LoopRailwayEvent): void {
  const statistics = state.statistics;
  switch (event.kind) {
    case 'trainArrived':
      statistics.trainCallsAroundLoops += 1;
      return;
    case 'goodsDelivered': {
      const station = railway.stations[event.stationId];
      if (station !== undefined) {
        station.storage[event.resource] = amountOf(station.storage, event.resource) + event.amount;
      }
      statistics.cargoUnitsDeliveredByTrain += event.amount;
      statistics.trainDeliveriesAroundLoops += event.amount;
      return;
    }
    case 'passengersBoarded':
      boardPassengers(state, event.workerIds);
      return;
    case 'passengersSetDown': {
      const arrived = setDownPassengers(state, data, railway, event.stationId, event.workerIds);
      statistics.passengersCarriedByTrain += arrived;
      statistics.trainDeliveriesAroundLoops += arrived;
      return;
    }
    case 'circuitCompleted':
    case 'firstTrainGranted':
    case 'trainDelivered':
    case 'trainDeparted':
    case 'goodsPickedUp':
      return;
  }
}
