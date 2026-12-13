// Names for things the game data does not name individually: a particular
// station, harbour, cottage or train. A building is called by its kind, and
// when its island has more than one of that kind it also carries a plate
// number taken from its entity id ("Cottage No. 14"); stations work the same
// way. The number never changes, so removing one does not rename the
// others, and it survives saving and loading.

import type { GameData } from '../../game-data';
import { findStation, type Building, type BuildingId, type GameState, type LoopStationId, type LoopTrainId } from '../../simulation';
import { joinAsSentence, namingText } from '../text';

export { joinAsSentence };

export function buildingName(state: GameState, data: GameData, buildingId: BuildingId): string {
  const building = state.buildings[buildingId];
  if (building === undefined) {
    return namingText.demolishedBuilding;
  }
  const kindName = data.buildings[building.kind].displayName;
  const hasNamesakeOnIsland = Object.values(state.buildings).some(
    (other) => other.id !== building.id && other.kind === building.kind && other.islandId === building.islandId,
  );
  return hasNamesakeOnIsland ? namingText.numbered(kindName, plateNumberOf(building.id)) : kindName;
}

/** The building's name with its island, for things that span islands such as sea routes. */
export function buildingNameWithIsland(state: GameState, data: GameData, buildingId: BuildingId): string {
  const building: Building | undefined = state.buildings[buildingId];
  const island = building === undefined ? undefined : state.islands[building.islandId];
  const name = buildingName(state, data, buildingId);
  return island === undefined ? name : namingText.withIsland(name, island.name);
}

export function stationName(state: GameState, stationId: LoopStationId): string {
  const found = findStation(state, stationId);
  if (found === null) {
    return namingText.station;
  }
  const hasNamesake = Object.keys(found.railway.stations).length > 1;
  return hasNamesake ? namingText.numbered(namingText.station, plateNumberOf(stationId)) : namingText.station;
}

export function trainName(trainId: LoopTrainId): string {
  return namingText.numbered(namingText.train, plateNumberOf(trainId));
}

/** The name of whatever a cart place is: a building, or a station's platform. */
export function placeName(state: GameState, data: GameData, placeId: string): string {
  return state.buildings[placeId] !== undefined ? buildingName(state, data, placeId) : stationName(state, placeId);
}

/** The number at the end of an id such as "building-14"; the whole id if it has none. */
export function plateNumberOf(id: string): string {
  const match = /(\d+)$/.exec(id);
  return match?.[1] ?? id;
}

/** "Station No. 3 and Depot", for lists of buildings or stations in a sentence. */
export function listOfBuildingNames(state: GameState, data: GameData, places: readonly { readonly id: string }[]): string {
  return joinAsSentence(places.map((place) => placeName(state, data, place.id)));
}
