// Looking up the rule for a harvested ground and how much a tile holds.

import type { BuildingKind, GameData, NaturalResourceDefinition, TerrainKind } from '../../game-data';
import type { GameState } from '../GameState';
import type { TileCoordinate } from '../world/worldState';

/** The rule for the ground a producer harvests, or null for a building that harvests nothing. */
export function groundHarvestedBy(data: GameData, buildingKind: BuildingKind): NaturalResourceDefinition | null {
  return data.naturalResources.grounds.find((ground) => ground.harvestedBy === buildingKind) ?? null;
}

/** The rule for a kind of ground, or null for ground that holds nothing to harvest (grass, shore, ocean). */
export function groundRuleFor(data: GameData, terrain: TerrainKind): NaturalResourceDefinition | null {
  return data.naturalResources.grounds.find((ground) => ground.terrain === terrain) ?? null;
}

export function tileIndexOf(state: GameState, coordinate: TileCoordinate): number {
  return coordinate.row * state.map.widthTiles + coordinate.column;
}

/** What the tile holds now, in units; a tile not listed is full. */
export function amountOnTile(state: GameState, ground: NaturalResourceDefinition, tileIndex: number): number {
  return state.naturalResources.amountByTileIndex[tileIndex] ?? ground.fullAmountPerTile;
}

/** What the tile holds as a share of full, from 0 (stripped) to 1 (full). */
export function shareOfFullOnTile(state: GameState, ground: NaturalResourceDefinition, tileIndex: number): number {
  return amountOnTile(state, ground, tileIndex) / ground.fullAmountPerTile;
}

/** Records a tile's new amount, forgetting it again once it is full. */
export function setAmountOnTile(state: GameState, ground: NaturalResourceDefinition, tileIndex: number, amount: number): void {
  const amounts = state.naturalResources.amountByTileIndex;
  if (amount >= ground.fullAmountPerTile) {
    delete amounts[tileIndex];
  } else {
    amounts[tileIndex] = Math.max(0, amount);
  }
}
