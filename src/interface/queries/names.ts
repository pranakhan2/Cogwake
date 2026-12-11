// Names for things the game data does not name individually: a particular
// station, harbour or cottage. A building is called by its kind, and when
// its island has more than one of that kind it also carries a plate number
// taken from its entity id ("Station No. 14"). The number never changes, so
// demolishing one building does not rename the others, and it survives
// saving and loading.

import type { GameData } from '../../game-data';
import type { Building, BuildingId, GameState } from '../../simulation';
import { namingText } from '../text';

export function buildingName(state: GameState, data: GameData, buildingId: BuildingId): string {
  const building = state.buildings[buildingId];
  if (building === undefined) {
    return namingText.demolishedBuilding;
  }
  const kindName = data.buildings[building.kind].displayName;
  const hasNamesakeOnIsland = Object.values(state.buildings).some(
    (other) => other.id !== building.id && other.kind === building.kind && other.islandId === building.islandId,
  );
  return hasNamesakeOnIsland ? namingText.numbered(kindName, plateNumberOf(building)) : kindName;
}

/** The building's name with its island, for things that span islands such as sea routes. */
export function buildingNameWithIsland(state: GameState, data: GameData, buildingId: BuildingId): string {
  const building: Building | undefined = state.buildings[buildingId];
  const island = building === undefined ? undefined : state.islands[building.islandId];
  const name = buildingName(state, data, buildingId);
  return island === undefined ? name : namingText.withIsland(name, island.name);
}

/** The number at the end of an id such as "building-14"; the whole id if it has none. */
function plateNumberOf(building: Building): string {
  const match = /(\d+)$/.exec(building.id);
  return match?.[1] ?? building.id;
}

/** "Station No. 3 and Depot", for lists of buildings in a sentence. */
export function listOfBuildingNames(state: GameState, data: GameData, buildings: readonly Building[]): string {
  return joinAsSentence(buildings.map((building) => buildingName(state, data, building.id)));
}

/** "a", "a and b", "a, b and c". */
export function joinAsSentence(parts: readonly string[]): string {
  if (parts.length <= 1) {
    return parts.join('');
  }
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
