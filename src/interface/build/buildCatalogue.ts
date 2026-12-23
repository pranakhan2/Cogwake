// The build dock's catalogue: its categories and what each holds. Buildings
// are sorted by what their game data says they do (a shore building is sea,
// a farm, like homes and storehouses, is town, any other producer is industry), so a new
// building finds its tray without touching the interface. The railway and
// road tools are two short lists here, the one place to add or remove a tool.
// Track is taken up with the dock's Remove button, like everything else.

import type { BuildingDefinition, BuildingKind, GameData, ResourceKind } from '../../game-data';
import type { GuidanceAction } from '../guidance/adviceTypes';
import type { OfferedTransportTool } from '../text';

export type BuildCategoryId = 'rails' | 'roads' | 'industry' | 'town' | 'sea';

/** The dock's buttons, left to right (top to bottom on a landscape phone). */
export const buildCategoryIds: readonly BuildCategoryId[] = ['rails', 'roads', 'industry', 'town', 'sea'];

export type BuildItem =
  | { readonly kind: 'building'; readonly buildingKind: BuildingKind }
  | { readonly kind: 'transportTool'; readonly tool: OfferedTransportTool }
  /** Charting a sea route from the viewed island's harbour, as the harbour's panel also offers. */
  | { readonly kind: 'seaRoute' };

/** The Rails tray, in order. */
export const railwayTools: readonly OfferedTransportTool[] = ['drawTrack', 'placeStation', 'buyTrain'];

/** The Roads tray, in order. */
export const roadTools: readonly OfferedTransportTool[] = ['drawRoad', 'removeRoad'];

export interface BuildCategory {
  readonly id: BuildCategoryId;
  readonly items: readonly BuildItem[];
}

/** Where a building belongs, from what its definition says it does. */
export function categoryOfBuilding(definition: BuildingDefinition, data: GameData): BuildCategoryId {
  if (definition.mustTouchOcean) {
    return 'sea';
  }
  const makes = Object.keys(definition.production?.outputs ?? {}) as ResourceKind[];
  const feedsPeople = makes.some((resource) => data.resources[resource].isEaten);
  return makes.length === 0 || feedsPeople ? 'town' : 'industry';
}

/** Every category with its items, buildings in the game data's menu order. */
export function buildCategories(data: GameData): BuildCategory[] {
  const buildingsIn = (category: BuildCategoryId): BuildItem[] =>
    data.buildingKinds
      .filter((buildingKind) => categoryOfBuilding(data.buildings[buildingKind], data) === category)
      .map((buildingKind) => ({ kind: 'building', buildingKind }));
  const toolsAmong = (tools: readonly OfferedTransportTool[]): BuildItem[] => tools.map((tool) => ({ kind: 'transportTool', tool }));
  const itemsByCategory: Readonly<Record<BuildCategoryId, readonly BuildItem[]>> = {
    rails: toolsAmong(railwayTools),
    roads: toolsAmong(roadTools),
    industry: buildingsIn('industry'),
    town: buildingsIn('town'),
    sea: [...buildingsIn('sea'), { kind: 'seaRoute' }],
  };
  return buildCategoryIds.map((id) => ({ id, items: itemsByCategory[id] }));
}

/** A name for the item that is unique across the dock: the building kind, the tool, or 'seaRoute'. */
export function buildItemKey(item: BuildItem): string {
  switch (item.kind) {
    case 'building':
      return item.buildingKind;
    case 'transportTool':
      return item.tool;
    case 'seaRoute':
      return 'seaRoute';
  }
}

/** The item a tap on the goal card's advice would use, if the dock offers it. */
export function itemKeySuggestedBy(action: GuidanceAction | null): string | null {
  switch (action?.kind) {
    case 'build':
      return action.buildingKind;
    case 'drawTrack':
      return 'drawTrack';
    case 'placeStation':
      return 'placeStation';
    case 'layRoad':
      return 'drawRoad';
    case 'buyTrain':
    case 'setTrainWagons':
      return 'buyTrain';
    case 'chartSeaRoute':
    case 'loadShip':
      return 'seaRoute';
    default:
      return null;
  }
}
