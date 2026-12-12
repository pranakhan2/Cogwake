// How a harbour's ships get their cargo. A ship loads only from its
// harbour; trains keep the harbour stocked with the goods its manifests
// name, through a station whose carts reach the harbour (GAME_DESIGN
// section 13).

import type { GameData, ResourceKind } from '../../game-data';
import {
  findStation,
  resourcesShippedFrom,
  seaRoutesUsingHarbour,
  stationHasTrainService,
  type Building,
  type BuildingId,
  type GameState,
  type RailwayStationId,
} from '../../simulation';
import { stationsServing } from './cartService';

export interface HarbourSupply {
  /** Goods ships load when leaving this harbour. */
  readonly shipped: readonly ResourceKind[];
  /** Stations whose carts reach the harbour and that a train calls at. */
  readonly supplyingStationIds: readonly RailwayStationId[];
  /** The harbours at the other end of routes whose ship leaves here empty. */
  readonly emptyDepartureDestinationIds: readonly BuildingId[];
}

export function harbourSupplyOf(state: GameState, data: GameData, harbour: Building): HarbourSupply {
  return {
    shipped: resourcesShippedFrom(state, harbour.id),
    supplyingStationIds: stationsServing(state, data, harbour.id)
      .map((entry) => entry.hub.id)
      .filter((stationId) => {
        const found = findStation(state, stationId);
        return found !== null && stationHasTrainService(found.railway, stationId);
      }),
    emptyDepartureDestinationIds: seaRoutesUsingHarbour(state, harbour.id)
      .filter((route) => {
        const leavesFromOrigin = route.originHarbourId === harbour.id;
        return (leavesFromOrigin ? route.manifests.outbound : route.manifests.return).length === 0;
      })
      .map((route) => (route.originHarbourId === harbour.id ? route.destinationHarbourId : route.originHarbourId)),
  };
}
