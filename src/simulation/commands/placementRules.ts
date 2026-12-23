// The rules for where a building may be placed. `findPlacementRefusal` asks
// about one tile; to look over a whole island (the highlighted tiles, the
// guidance's choice of site), take `placementRulesFor` once and ask it about
// every tile, as it works out what all of them share only once.

import type { BuildingDefinition, BuildingKind, GameData } from '../../game-data';
import { findConstructionPayer } from '../economy/constructionPayment';
import { hasItsLandmark } from '../economy/landmarks';
import type { IslandId } from '../entityIds';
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
  return placementRulesFor(state, data, buildingKind)(coordinate);
}

/** The same rules for any number of tiles, for as long as the state stays as it is. */
export function placementRulesFor(state: GameState, data: GameData, buildingKind: BuildingKind): (coordinate: TileCoordinate) => Refusal | null {
  if (!isBuildingUnlocked(state, data, buildingKind)) {
    return () => ({ reason: 'buildingLocked' });
  }
  const definition = data.buildings[buildingKind];
  const transportOn = transportLookup(state);
  const landmarkOn = rememberedByIsland((islandId) => hasItsLandmark(state, data, buildingKind, islandId));
  const payerOn = rememberedByIsland((islandId) => findConstructionPayer(state, data, buildingKind, islandId));
  return (coordinate) => {
    const refusal = groundRefusal(state, data, definition, coordinate, landmarkOn, transportOn);
    const islandId = tileAt(state.map, coordinate)?.islandId ?? null;
    if (refusal !== null || islandId === null) {
      return refusal;
    }
    const payer = payerOn(islandId);
    return payer.canPay ? null : { reason: 'cannotAfford', missingResources: payer.shortfall };
  };
}

/** The first rule the tile itself breaks, whoever pays. */
function groundRefusal(
  state: GameState,
  data: GameData,
  definition: BuildingDefinition,
  coordinate: TileCoordinate,
  hasLandmarkOn: (islandId: IslandId) => boolean,
  transportOn: (coordinate: TileCoordinate) => TransportBlockage | null,
): Refusal | null {
  const tile = tileAt(state.map, coordinate);
  if (tile === null) {
    return { reason: 'tileOutsideMap' };
  }
  if (!terrainAllows(tile, definition, data) || tile.islandId === null) {
    return { reason: 'terrainNotAllowed' };
  }
  if (hasLandmarkOn(tile.islandId)) {
    return { reason: 'islandHasOneAlready' };
  }
  if (tile.buildingId !== null) {
    return { reason: 'tileOccupied' };
  }
  const blockage = transportOn(coordinate);
  if (blockage !== null) {
    return { reason: blockage };
  }
  if (!hasRequiredTerrainNearby(state, definition, coordinate)) {
    return { reason: 'requiredTerrainNotNearby' };
  }
  if (definition.mustTouchOcean && !touchesOceanAlongAnEdge(state.map, coordinate, terrainLookup(state))) {
    return { reason: 'mustTouchOcean' };
  }
  return null;
}

/** Works the answer out once for each island asked about. */
function rememberedByIsland<Answer>(workOut: (islandId: IslandId) => Answer): (islandId: IslandId) => Answer {
  const answers = new Map<IslandId, { readonly answer: Answer }>();
  return (islandId) => {
    const known = answers.get(islandId) ?? { answer: workOut(islandId) };
    answers.set(islandId, known);
    return known.answer;
  };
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

type TransportBlockage = 'tileHasTrack' | 'tileHasRoad' | 'tileReserved';

/** Track, road or works in progress on a tile, which keep buildings off it. */
function transportLookup(state: GameState): (coordinate: TileCoordinate) => TransportBlockage | null {
  const trackKeys = Object.values(state.railways).map(trackTileKeys);
  const reservedKeys = reservedTileKeysExcept(state, null);
  return (coordinate) => {
    const key = tileKey(coordinate);
    if (trackKeys.some((keys) => keys.has(key))) {
      return 'tileHasTrack';
    }
    if (hasRoad(state.roads, coordinate)) {
      return 'tileHasRoad';
    }
    return reservedKeys.has(key) ? 'tileReserved' : null;
  };
}
