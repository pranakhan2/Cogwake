// The game's buildings and stations as the cart rules see them (CartPlace,
// see roads/cartPlaces). Each place shares its building's or station's own
// storage object, so goods carts pick up and put down change it directly.
//
// - A finished depot or harbour is a storehouse. A harbour wants a hold
//   load of each good its ships load there, so its carts' fellow
//   storehouses keep it stocked: harbours are filled by carts.
// - A finished producer is a workplace: it offers its outputs and wants a
//   full store of each input.
// - A station's yard (where trains set goods down and carts bring them) is
//   a station. What it wants waiting for trains is filled in afterwards by
//   stationDemand, which needs cart reach first.
// - Everything else (cottages, construction sites) is 'other': carts go round it.
//   A finished cottage's pantry is filled on foot, but a long haul brings
//   food once it is empty (longHaulWants), so a cottage out of walking reach
//   of any food still gets fed and settled.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { GameState } from '../GameState';
import type { LoopRailway, LoopStation } from '../loopRailway';
import { foodKinds } from '../population/foodKinds';
import type { CartPlace } from '../roads/cartPlaces';
import { resourcesShippedFrom } from '../shipping/seaRouteQueries';
import { hasGoodsService } from '../trains/trainService';

/** Places in a fixed order (buildings, then stations by railway), so cart choices never depend on chance. */
export function transportPlacesOf(state: GameState, data: GameData): CartPlace[] {
  const buildingPlaces = Object.values(state.buildings).map((building) => placeForBuilding(state, data, building));
  const stationPlaces = Object.values(state.railways).flatMap((railway) =>
    Object.values(railway.stations).map((station) => placeForStation(data, railway, station)),
  );
  return [...buildingPlaces, ...stationPlaces];
}

function placeForBuilding(state: GameState, data: GameData, building: Building): CartPlace {
  const definition = data.buildings[building.kind];
  const base = {
    id: building.id,
    islandId: building.islandId,
    tile: building.tile,
    storage: building.storage,
    capacityPerResource: definition.storageCapacityPerResource,
    hasTrainService: false,
  };
  if (!isComplete(building)) {
    return { ...base, role: 'other', offers: [], wants: {} };
  }
  if (definition.isStorehouse) {
    return { ...base, role: 'storehouse', offers: [], wants: dockWants(state, data, building) };
  }
  if (definition.housing !== null) {
    return { ...base, role: 'other', offers: [], wants: {}, longHaulWants: fullPantry(data, definition.storageCapacityPerResource) };
  }
  const recipe = definition.production;
  if (recipe !== null) {
    const wants: ResourceAmounts = {};
    for (const resource of Object.keys(recipe.inputs) as (keyof ResourceAmounts)[]) {
      wants[resource] = definition.storageCapacityPerResource;
    }
    return { ...base, role: 'workplace', offers: Object.keys(recipe.outputs) as (keyof ResourceAmounts)[], wants, isOutOfInputs: building.production?.stall === 'missingInputs' };
  }
  return { ...base, role: 'other', offers: [], wants: {} };
}

/** A full store of every kind of food. */
function fullPantry(data: GameData, unitsOfEach: number): ResourceAmounts {
  return Object.fromEntries(foodKinds(data).map((kind) => [kind, unitsOfEach]));
}

/** A hold load of each good the vessels that dock here load, as far as the dock holds. */
function dockWants(state: GameState, data: GameData, building: Building): ResourceAmounts {
  const wants: ResourceAmounts = {};
  const { berths, storageCapacityPerResource } = data.buildings[building.kind];
  if (berths === undefined) {
    return wants;
  }
  const holdLoad = Math.min(data.vehicles[berths].cargoCapacityUnits, storageCapacityPerResource);
  for (const resource of resourcesShippedFrom(state, building.id)) {
    wants[resource] = holdLoad;
  }
  return wants;
}

function placeForStation(data: GameData, railway: LoopRailway, station: LoopStation): CartPlace {
  return {
    id: station.id,
    islandId: railway.islandId,
    tile: station.tile,
    role: 'station',
    storage: station.storage,
    capacityPerResource: data.railway.track.stationPlatformCapacityPerResource,
    offers: [],
    wants: {},
    hasTrainService: hasGoodsService(railway, data.railway),
  };
}
