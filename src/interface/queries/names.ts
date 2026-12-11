// Names for things the game data does not name individually: a particular
// station, harbour or cottage. A building is called by its kind, numbered
// when its island has more than one of that kind ("Station 2").

import type { GameData } from '../../game-data';
import type { Building, BuildingId, GameState } from '../../simulation';

export function buildingName(state: GameState, data: GameData, buildingId: BuildingId): string {
  const building = state.buildings[buildingId];
  if (building === undefined) {
    return 'a demolished building';
  }
  const kindName = data.buildings[building.kind].displayName;
  const sameKindOnIsland = Object.values(state.buildings).filter(
    (other) => other.kind === building.kind && other.islandId === building.islandId,
  );
  if (sameKindOnIsland.length <= 1) {
    return kindName;
  }
  return `${kindName} ${sameKindOnIsland.indexOf(building) + 1}`;
}

/** The building's name with its island, for things that span islands such as sea routes. */
export function buildingNameWithIsland(state: GameState, data: GameData, buildingId: BuildingId): string {
  const building: Building | undefined = state.buildings[buildingId];
  const island = building === undefined ? undefined : state.islands[building.islandId];
  const name = buildingName(state, data, buildingId);
  return island === undefined ? name : `${name}, ${island.name}`;
}
