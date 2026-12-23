// The build dock's catalogue: its categories and what each holds. Buildings
// are sorted by what their game data says they do: a shore building or a dock is sea, a
// producer that needs no goods is a mine if it digs its ground and harvest if
// that ground grows, one that turns goods into goods is works, and homes and storehouses are town. So a
// new building finds its tray without touching the interface. The railway and
// road tools are two short lists here, the one place to add or remove a tool.
// Track is taken up with the dock's Remove button, like everything else.

import { terrainDefinitions, type BuildingDefinition, type BuildingKind, type GameData, type VesselKind } from '../../game-data';
import type { GuidanceAction } from '../guidance/adviceTypes';
import type { OfferedTransportTool } from '../text';

export type BuildCategoryId = 'rails' | 'roads' | 'harvest' | 'mines' | 'works' | 'town' | 'sea';

/** The dock's buttons, left to right (top to bottom on a landscape phone). */
export const buildCategoryIds: readonly BuildCategoryId[] = ['rails', 'roads', 'harvest', 'mines', 'works', 'town', 'sea'];

export type BuildItem =
  | { readonly kind: 'building'; readonly buildingKind: BuildingKind }
  | { readonly kind: 'transportTool'; readonly tool: OfferedTransportTool }
  /** Charting a route for a vessel from the viewed island's harbour or airship dock, as the dock's panel also offers. */
  | { readonly kind: 'seaRoute'; readonly vessel: VesselKind };

/** The Rails tray, in order. */
export const railwayTools: readonly OfferedTransportTool[] = ['drawTrack', 'placeStation', 'buyTrain'];

/** The Roads tray, in order. */
export const roadTools: readonly OfferedTransportTool[] = ['drawRoad', 'removeRoad'];

export interface BuildCategory {
  readonly id: BuildCategoryId;
  readonly items: readonly BuildItem[];
}

/** Where a building belongs, from what its definition says it does. */
export function categoryOfBuilding(definition: BuildingDefinition): BuildCategoryId {
  if (definition.mustTouchOcean || definition.berths !== undefined) {
    return 'sea';
  }
  if (definition.production === null) {
    return 'town';
  }
  if (Object.keys(definition.production.inputs).length > 0) {
    return 'works';
  }
  return digsItsGround(definition) ? 'mines' : 'harvest';
}

/** Works the ground it must stand by, or else the ground it stands on. */
function digsItsGround({ mustBeOnOrNextTo, allowedTerrain }: BuildingDefinition): boolean {
  const worked = mustBeOnOrNextTo === null ? allowedTerrain : [mustBeOnOrNextTo];
  return worked.every((terrain) => terrainDefinitions[terrain].isDug === true);
}

/** Every category with its items, buildings in the game data's menu order. */
export function buildCategories(data: GameData): BuildCategory[] {
  const buildingsIn = (category: BuildCategoryId): BuildItem[] =>
    data.buildingKinds
      .filter((buildingKind) => categoryOfBuilding(data.buildings[buildingKind]) === category)
      .map((buildingKind) => ({ kind: 'building', buildingKind }));
  const toolsAmong = (tools: readonly OfferedTransportTool[]): BuildItem[] => tools.map((tool) => ({ kind: 'transportTool', tool }));
  const itemsByCategory: Readonly<Record<BuildCategoryId, readonly BuildItem[]>> = {
    rails: toolsAmong(railwayTools),
    roads: toolsAmong(roadTools),
    harvest: buildingsIn('harvest'),
    mines: buildingsIn('mines'),
    works: buildingsIn('works'),
    town: buildingsIn('town'),
    sea: docksWithTheirRoutesFirst(buildingsIn('sea'), data),
  };
  return buildCategoryIds.map((id) => ({ id, items: itemsByCategory[id] }));
}

/** Each dock with the route that sets out from it beside it, then whatever else stands by the sea. */
function docksWithTheirRoutesFirst(buildings: readonly BuildItem[], data: GameData): BuildItem[] {
  const vesselAt = (item: BuildItem) => (item.kind === 'building' ? data.buildings[item.buildingKind].berths : undefined);
  const docks = buildings.flatMap((dock): BuildItem[] => {
    const vessel = vesselAt(dock);
    return vessel === undefined ? [] : [dock, { kind: 'seaRoute', vessel }];
  });
  return [...docks, ...buildings.filter((building) => vesselAt(building) === undefined)];
}

/** A name for the item that is unique across the dock: the building kind, the tool, 'seaRoute' or 'airRoute'. */
export function buildItemKey(item: BuildItem): string {
  switch (item.kind) {
    case 'building':
      return item.buildingKind;
    case 'transportTool':
      return item.tool;
    case 'seaRoute':
      return item.vessel === 'airship' ? 'airRoute' : 'seaRoute';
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
      return action.vessel === 'airship' ? 'airRoute' : 'seaRoute';
    case 'loadShip':
      return 'seaRoute';
    default:
      return null;
  }
}
