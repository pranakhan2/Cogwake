// Where builders go to work on works: the first land tile of the step under
// way, or for a bridge (whose tiles are all water) the bank it starts from.
// Builders walk there like to any workplace; while they are at work the
// works move on step by step beneath them.

import type { GameState } from '../GameState';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { Works } from './worksState';

export function worksSiteTile(state: GameState, works: Works): TileCoordinate | null {
  const step = works.remainingSteps[0];
  if (step === undefined) {
    return null;
  }
  const isLand = (tile: TileCoordinate) => {
    const mapTile = tileAt(state.map, tile);
    return mapTile !== null && mapTile.terrain !== 'ocean' && mapTile.islandId === works.islandId && mapTile.buildingId === null;
  };
  return step.tiles.find(isLand) ?? step.routeTiles.find(isLand) ?? null;
}
