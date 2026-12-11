// How a harbour's ships get their cargo. A ship loads only from its
// harbour; trains keep the harbour stocked with the goods its manifests
// name, at a station serving the harbour, drawn from storehouses at the
// line's other stops (GAME_DESIGN section 13).

import type { GameData, ResourceKind } from '../../game-data';
import {
  resourcesShippedFrom,
  seaRoutesUsingHarbour,
  storehousesServedBy,
  trainLinesStoppingAt,
  type Building,
  type BuildingId,
  type GameState,
} from '../../simulation';
import { stationsServing } from './catchment';

export interface HarbourSupply {
  /** Goods ships load when leaving this harbour. */
  readonly shipped: readonly ResourceKind[];
  /** Stations near the harbour on a line that reaches a storehouse elsewhere. */
  readonly supplyingStations: readonly Building[];
  /** The harbours at the other end of routes whose ship leaves here empty. */
  readonly emptyDepartureDestinationIds: readonly BuildingId[];
}

export function harbourSupplyOf(state: GameState, data: GameData, harbour: Building): HarbourSupply {
  return {
    shipped: resourcesShippedFrom(state, harbour.id),
    supplyingStations: stationsServing(state, data, harbour).filter((station) =>
      reachesAnotherStorehouse(state, data, station, harbour),
    ),
    emptyDepartureDestinationIds: seaRoutesUsingHarbour(state, harbour.id)
      .filter((route) => {
        const leavesFromOrigin = route.originHarbourId === harbour.id;
        return (leavesFromOrigin ? route.manifests.outbound : route.manifests.return).length === 0;
      })
      .map((route) => (route.originHarbourId === harbour.id ? route.destinationHarbourId : route.originHarbourId)),
  };
}

function reachesAnotherStorehouse(state: GameState, data: GameData, station: Building, harbour: Building): boolean {
  return trainLinesStoppingAt(state, station.id).some((line) =>
    line.stopStationIds.some((stopId) => {
      const stop = state.buildings[stopId];
      return (
        stop !== undefined &&
        stop.id !== station.id &&
        storehousesServedBy(state, data, stop).some((storehouse) => storehouse.id !== harbour.id)
      );
    }),
  );
}
