// The rules for where a building may be placed. The presentation can call
// `findPlacementRefusal` for every tile to highlight the valid ones.

import type { BuildingDefinition, BuildingKind, GameData } from '../../game-data';
import { findConstructionPayer } from '../economy/constructionPayment';
import type { GameState } from '../GameState';
import { isBuildingUnlocked } from '../progression/unlocks';
import { isTileUnderTrack } from '../transport/transportQueries';
import { touchesOceanAlongAnEdge } from '../world/harbourSites';
import { allNeighboursOf, tileAt } from '../world/tileMap';
import type { Tile, TileCoordinate } from '../world/worldState';
import type { Refusal } from './commandTypes';

/** Null if `buildingKind` may be placed on `coordinate` right now; otherwise the first rule it breaks. */
export function findPlacementRefusal(
  state: GameState,
  data: GameData,
  buildingKind: BuildingKind,
  coordinate: TileCoordinate,
): Refusal | null {
  const definition = data.buildings[buildingKind];
  const tile = tileAt(state.map, coordinate);
  if (!isBuildingUnlocked(state, data, buildingKind)) {
    return { reason: 'buildingLocked' };
  }
  if (tile === null) {
    return { reason: 'tileOutsideMap' };
  }
  if (!terrainAllows(tile, definition, data) || tile.islandId === null) {
    return { reason: 'terrainNotAllowed' };
  }
  if (tile.buildingId !== null) {
    return { reason: 'tileOccupied' };
  }
  if (isTileUnderTrack(state, coordinate)) {
    return { reason: 'tileHasTrack' };
  }
  if (!hasRequiredTerrainNearby(state, definition, coordinate)) {
    return { reason: 'requiredTerrainNotNearby' };
  }
  if (definition.mustTouchOcean && !touchesOceanAlongAnEdge(state.map, coordinate, terrainLookup(state))) {
    return { reason: 'mustTouchOcean' };
  }
  const payer = findConstructionPayer(state, data, buildingKind, tile.islandId);
  if (!payer.canPay) {
    return { reason: 'cannotAfford', missingResources: payer.shortfall };
  }
  return null;
}

function terrainAllows(tile: Tile, definition: BuildingDefinition, data: GameData): boolean {
  return data.terrain[tile.terrain].isBuildable && definition.allowedTerrain.includes(tile.terrain);
}

/** "On or next to": the tile itself or any of its eight neighbours has the required terrain. */
function hasRequiredTerrainNearby(
  state: GameState,
  definition: BuildingDefinition,
  coordinate: TileCoordinate,
): boolean {
  const requiredTerrain = definition.mustBeOnOrNextTo;
  if (requiredTerrain === null) {
    return true;
  }
  const lookup = terrainLookup(state);
  return [coordinate, ...allNeighboursOf(state.map, coordinate)].some(
    (nearby) => lookup(nearby) === requiredTerrain,
  );
}

function terrainLookup(state: GameState) {
  return (coordinate: TileCoordinate) => tileAt(state.map, coordinate)?.terrain ?? 'ocean';
}
