// Identifiers by which entities in the GameState refer to each other, and
// how new ones are issued. Ids are strings such as "building-12" so that
// saved games stay readable.

import type { GameState } from './GameState';
import type { LoopRailwayEntityCategory } from './loopRailway/loopRailwayState';

/** Islands are named after their role ("island-home"), as the slice has one of each. */
export type IslandId = string;
export type BuildingId = string;
export type WorkerId = string;
export type SeaRouteId = string;
/** A building job for track, a road or a station (see works). */
export type WorksId = string;
/** Where a worker works: a building, or the works they are building as one of its crew. */
export type WorkplaceId = BuildingId | WorksId;

/**
 * Kinds of entity ids are issued for. The railway's own ('loopStation',
 * 'loopTrain', 'circuitWorks') come from the same counter, so every id in a
 * game is unique.
 */
export type EntityCategory = 'island' | 'building' | 'worker' | 'seaRoute' | 'works' | LoopRailwayEntityCategory;

/** Returns a new id never used before in this game, and records that it is used. */
export function issueEntityId(state: GameState, category: EntityCategory): string {
  const entityNumber = state.nextEntityNumber;
  state.nextEntityNumber += 1;
  return `${category}-${entityNumber}`;
}
