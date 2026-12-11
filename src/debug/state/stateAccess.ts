// The one place where the debug mode reads the GameState's shape. The game's
// rules and state types are changing while the debug mode is used, so every
// read goes through these small accessors, which tolerate fields that are
// missing (not added yet, or from an older save). When a state type changes,
// this file is the one to update.

import type { GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import type {
  Building,
  ConstructionState,
  GameState,
  Island,
  IslandId,
  SeaRoute,
  TrackSegment,
  TrainLine,
  Worker,
} from '../../simulation';

export function buildingsOf(state: GameState): Building[] {
  return Object.values(state.buildings ?? {});
}

export function workersOf(state: GameState): Worker[] {
  return Object.values(state.workers ?? {});
}

export function trainLinesOf(state: GameState): TrainLine[] {
  return Object.values(state.trainLines ?? {});
}

export function seaRoutesOf(state: GameState): SeaRoute[] {
  return Object.values(state.seaRoutes ?? {});
}

export function trackSegmentsOf(state: GameState): TrackSegment[] {
  return Object.values(state.trackSegments ?? {});
}

export function islandsOf(state: GameState): Island[] {
  return Object.values(state.islands ?? {});
}

export function buildingWithId(state: GameState, buildingId: string | null | undefined): Building | null {
  return buildingId === null || buildingId === undefined ? null : (state.buildings?.[buildingId] ?? null);
}

export function workerWithId(state: GameState, workerId: string): Worker | null {
  return state.workers?.[workerId] ?? null;
}

export function islandNameOf(state: GameState, islandId: IslandId | null): string {
  if (islandId === null) {
    return 'at sea';
  }
  return state.islands?.[islandId]?.name ?? islandId;
}

export function storageOf(building: Building): ResourceAmounts {
  return building.storage ?? {};
}

export function amountIn(amounts: ResourceAmounts, resource: ResourceKind): number {
  return amounts[resource] ?? 0;
}

/** Null for a complete building, and for buildings saved before construction took time. */
export function constructionOf(building: Building): ConstructionState | null {
  return building.construction ?? null;
}

export function builderIdsOf(building: Building): string[] {
  return constructionOf(building)?.builderWorkerIds ?? [];
}

export function assignedWorkerIdsOf(building: Building): string[] {
  return building.assignedWorkerIds ?? [];
}

export function residentIdsOf(building: Building): string[] {
  return building.housing?.residentWorkerIds ?? [];
}

export function isSettlingIn(worker: Worker): boolean {
  return worker.isSettlingIn === true;
}

export function workerPostsOf(data: GameData, building: Building): number {
  return data.buildings[building.kind]?.workerPosts ?? 0;
}

export function storageCapacityOf(data: GameData, building: Building): number {
  return data.buildings[building.kind]?.storageCapacityPerResource ?? 0;
}

export function catchmentRadiusOf(data: GameData, building: Building): number | null {
  return data.buildings[building.kind]?.catchmentRadiusTiles ?? null;
}

export function isStorehouseKind(data: GameData, building: Building): boolean {
  return data.buildings[building.kind]?.isStorehouse ?? false;
}

export function displayNameOfKind(data: GameData, building: Building): string {
  return data.buildings[building.kind]?.displayName ?? building.kind;
}

export function ticksPerSecondOf(data: GameData): number {
  return data.simulation?.ticksPerSecond ?? 10;
}

export function gameSecondsAt(data: GameData, tick: number): number {
  return tick / ticksPerSecondOf(data);
}

/** "#12" for "building-12": short enough for tables and map labels, still unique. */
export function shortId(id: string): string {
  const match = /-(\d+)$/.exec(id);
  return match === null ? id : `#${match[1]}`;
}

/** "quarry #12": what the debug window calls a building everywhere. */
export function buildingLabel(building: Building): string {
  return `${building.kind} ${shortId(building.id)}`;
}

export function buildingLabelById(state: GameState, buildingId: string | null | undefined): string {
  const building = buildingWithId(state, buildingId);
  if (building !== null) {
    return buildingLabel(building);
  }
  return buildingId === null || buildingId === undefined ? '—' : `${shortId(buildingId)} (gone)`;
}

/**
 * The hand-drawn railways (src/simulation/railway) are not yet part of the
 * GameState; once integrated they are expected under `railways`. Returns an
 * empty record until then, so railway sections can be added without guards.
 */
export function railwaysOf(state: GameState): Record<string, unknown> {
  const railways = (state as unknown as { railways?: unknown }).railways;
  return typeof railways === 'object' && railways !== null ? (railways as Record<string, unknown>) : {};
}
