// Which kind of vessel a dock berths and a route uses. A route stores no
// vessel kind of its own: the building it sets out from decides, so a route
// between harbours has a steamship and one between airship docks an airship.

import type { BuildingKind, GameData, VesselDefinition, VesselKind } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { GameState } from '../GameState';
import type { SeaRoute } from './seaRouteState';

/** The vessels that dock at this building; null if it is no dock at all. */
export function berthOf(data: GameData, building: Building | undefined): VesselKind | null {
  return building === undefined ? null : (data.buildings[building.kind].berths ?? null);
}

/** The building that vessels of this kind dock at; null in game data without one. */
export function dockKindFor(data: GameData, vessel: VesselKind): BuildingKind | null {
  return data.buildingKinds.find((kind) => data.buildings[kind].berths === vessel) ?? null;
}

/** A route's docks cannot be demolished while it runs, so the origin is always there to ask. */
export function vesselKindOf(state: GameState, data: GameData, seaRoute: SeaRoute): VesselKind {
  return berthOf(data, state.buildings[seaRoute.originHarbourId]) ?? 'steamship';
}

export function vesselOf(state: GameState, data: GameData, seaRoute: SeaRoute): VesselDefinition {
  return data.vehicles[vesselKindOf(state, data, seaRoute)];
}
