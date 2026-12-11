// Where a harbour may stand: a shore tile with open ocean along one of its edges.

import type { TerrainKind } from '../../game-data';
import { edgeNeighboursOf } from './tileMap';
import type { MapDimensions, TileCoordinate } from './worldState';

export type TerrainLookup = (coordinate: TileCoordinate) => TerrainKind;

/** True if one of the four edge neighbours is ocean (a corner touch is not enough to moor a ship). */
export function touchesOceanAlongAnEdge(
  map: MapDimensions,
  coordinate: TileCoordinate,
  terrainAtCoordinate: TerrainLookup,
): boolean {
  return edgeNeighboursOf(map, coordinate).some((neighbour) => terrainAtCoordinate(neighbour) === 'ocean');
}

export function isHarbourSite(map: MapDimensions, coordinate: TileCoordinate, terrainAtCoordinate: TerrainLookup): boolean {
  return terrainAtCoordinate(coordinate) === 'shore' && touchesOceanAlongAnEdge(map, coordinate, terrainAtCoordinate);
}

/**
 * Harbour sites of an island on the side facing another island: the half of
 * the coast nearer the other island's centre.
 */
export function harbourSitesFacing(
  map: MapDimensions,
  islandTiles: readonly TileCoordinate[],
  islandCentre: TileCoordinate,
  otherIslandCentre: TileCoordinate,
  terrainAtCoordinate: TerrainLookup,
): TileCoordinate[] {
  const towardsOtherColumn = otherIslandCentre.column - islandCentre.column;
  const towardsOtherRow = otherIslandCentre.row - islandCentre.row;
  return islandTiles.filter((coordinate) => {
    const facingAmount =
      (coordinate.column - islandCentre.column) * towardsOtherColumn +
      (coordinate.row - islandCentre.row) * towardsOtherRow;
    return facingAmount > 0 && isHarbourSite(map, coordinate, terrainAtCoordinate);
  });
}
