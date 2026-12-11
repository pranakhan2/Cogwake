// The placeBuilding command: check the placement rules, pay, then open a
// construction site. The island's workers raise it over time (see
// economy/constructionSystem).

import type { GameData } from '../../game-data';
import { openConstructionSite } from '../economy/constructBuilding';
import { findConstructionPayer } from '../economy/constructionPayment';
import { takeFromIslandStorage } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { tileAt } from '../world/tileMap';
import { type CommandResult, type PlaceBuildingCommand, refusedWith, succeeded } from './commandTypes';
import { findPlacementRefusal } from './placementRules';

export function placeBuilding(state: GameState, data: GameData, command: PlaceBuildingCommand): CommandResult {
  const refusal = findPlacementRefusal(state, data, command.buildingKind, command.tile);
  if (refusal !== null) {
    return refusedWith(refusal);
  }
  // Safe: findPlacementRefusal has confirmed the tile is on an island and the cost is covered.
  const islandId = tileAt(state.map, command.tile)?.islandId ?? '';
  const payer = findConstructionPayer(state, data, command.buildingKind, islandId);
  if (payer.canPay) {
    takeFromIslandStorage(state, data, payer.payingIslandId, data.buildings[command.buildingKind].constructionCost);
  }
  const site = openConstructionSite(state, data, command.buildingKind, command.tile);
  return succeeded(site.id);
}
