// The rules for where a building may be placed. The presentation can call
// `findPlacementRefusal` for every tile to highlight the valid ones.

import type { BuildingDefinition, BuildingKind, GameData } from '../../game-data';
import { findConstructionPayer } from '../economy/constructionPayment';
import { hasItsLandmark } from '../economy/landmarks';
import type { GameState } from '../GameState';
import { isBuildingUnlocked } from '../progression/unlocks';
import { trackTileKeys } from '../loopRailway';
import { tileKey } from '../railway/tileSteps';
import { hasRoad } from '../roads/roadState';
import { reservedTileKeysExcept } from '../works/worksGround';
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
  if (hasItsLandmark(state, data, buildingKind, tile.islandId)) {
    return { reason: 'islandHasOneAlready' };
  }
  if (tile.buildingId !== null) {
    return { reason: 'tileOccupied' };
  }
  const blockage = transportOn(state, coordinate);
  if (blockage !== null) {
    return { reason: blockage };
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

/** Track, road or works in progress on the tile, which keep buildings off it. */
function transportOn(state: GameState, coordinate: TileCoordinate): 'tileHasTrack' | 'tileHasRoad' | 'tileReserved' | null {
  const key = tileKey(coordinate);
  const hasTrack = Object.values(state.railways).some((railway) => trackTileKeys(railway).has(key));
  if (hasTrack) {
    return 'tileHasTrack';
  }
  if (hasRoad(state.roads, coordinate)) {
    return 'tileHasRoad';
  }
  return reservedTileKeysExcept(state, null).has(key) ? 'tileReserved' : null;
}
