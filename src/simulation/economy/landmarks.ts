// Landmarks: buildings that serve the town by standing there, such as the
// clock tower. An island has room for one of each kind. Whoever lives within
// hearing of a finished one works a little quicker, fed or hungry. Hearing
// two landmarks is no better than hearing the one that hurries people most,
// so the hurry never grows past that.

import type { BuildingKind, GameData } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Building } from './buildingState';
import { isComplete } from './constructionSites';

/** The share by which living here quickens a resident's work: 0 out of hearing of any landmark. */
export function workHurryAt(state: GameState, data: GameData, home: Building): number {
  let hurry = 0;
  for (const building of Object.values(state.buildings)) {
    const landmark = data.buildings[building.kind].landmark;
    if (landmark !== undefined && hears(data, home, building)) {
      hurry = Math.max(hurry, landmark.workHurry);
    }
  }
  return hurry;
}

/** The homes, with anybody in them or not, within hearing of the landmark. */
export function homesHearing(state: GameState, data: GameData, landmark: Building): Building[] {
  return Object.values(state.buildings).filter((building) => building.housing !== null && hears(data, building, landmark));
}

/** True if the island has one of this kind of landmark already, finished or going up, rebuilt as a better one or not. */
export function hasItsLandmark(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId): boolean {
  const first = firstKindOf(data, kind);
  return (
    data.buildings[kind].landmark !== undefined &&
    Object.values(state.buildings).some((building) => building.islandId === islandId && firstKindOf(data, building.kind) === first)
  );
}

/** The kind this one is rebuilt from, as far back as that goes; the kind itself if none. */
function firstKindOf(data: GameData, kind: BuildingKind): BuildingKind {
  const { rebuiltFrom } = data.buildings[kind];
  return rebuiltFrom === undefined ? kind : firstKindOf(data, rebuiltFrom);
}

function hears(data: GameData, home: Building, landmark: Building): boolean {
  const reach = data.buildings[landmark.kind].landmark?.hearingTiles ?? 0;
  const distance = Math.hypot(home.tile.column - landmark.tile.column, home.tile.row - landmark.tile.row);
  return isComplete(landmark) && home.islandId === landmark.islandId && distance <= reach;
}
