// One row per storehouse (depot or harbour) for the logistics tab: what it
// holds, which stations it and its carts are linked with, and for a harbour
// what its ships load there.

import type { GameData } from '../../../game-data';
import type { GameState } from '../../../simulation';
import { cartViewOf, hubsInReach, resourcesShippedFrom } from '../../state/simulationQueries';
import { buildingLabel, buildingsOf, islandNameOf, isStorehouseKind, storageCapacityOf, storageOf } from '../../state/stateAccess';
import { placeLabel } from '../../state/transportAccess';
import { storageText } from '../buildings/buildingRows';
import { cartCountText } from './railwayRows';

export interface StorehouseRow {
  readonly buildingId: string;
  readonly storehouse: string;
  readonly island: string;
  readonly contents: string;
  readonly carts: string;
  readonly stationsLinked: string;
  readonly shipsLoadHere: string;
}

export function storehouseRows(state: GameState, data: GameData, islandFilter: string): StorehouseRow[] {
  const view = cartViewOf(state, data);
  const stations = view.hubs.filter((hub) => hub.role === 'station');
  return buildingsOf(state)
    .filter((building) => isStorehouseKind(data, building) && (islandFilter === 'all' || building.islandId === islandFilter))
    .map((storehouse) => {
      // A station is linked when the storehouse's carts reach it, so platform goods can come into storage and back out.
      const linked = stations.filter((station) => hubsInReach(view, station).some((entry) => entry.hub.id === storehouse.id));
      const shipped = data.buildings[storehouse.kind].berths !== undefined ? resourcesShippedFrom(state, storehouse.id) : [];
      return {
        buildingId: storehouse.id,
        storehouse: buildingLabel(storehouse),
        island: islandNameOf(state, storehouse.islandId),
        contents: storageText(storageOf(storehouse), storageCapacityOf(data, storehouse)),
        carts: cartCountText(state, storehouse.id),
        stationsLinked: linked.length === 0 ? 'no station in cart reach' : linked.map((station) => placeLabel(state, station.id)).join(', '),
        shipsLoadHere: data.buildings[storehouse.kind].berths === undefined ? '—' : shipped.length === 0 ? 'nothing (no manifest from here)' : shipped.join(', '),
      };
    });
}
