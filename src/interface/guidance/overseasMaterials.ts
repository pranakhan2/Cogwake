// When the ship to an island being settled should stop carrying wood and
// stone. Once the island has what its first buildings cost, only grain is
// wanted, unless the advice for settling it is itself asking for more wood
// or stone, or waiting for the ship that brings them: a second cottage, say,
// where the first is too far from the diggings. Taking them off the ship
// then would only have them asked for again, by turns, for ever. The iron
// island, the coal island and the clay shoals all ask here.

import type { BuildingKind, GameData } from '../../game-data';
import { findConstructionPayer, type GameState, type IslandId } from '../../simulation';
import type { Advice } from './adviceTypes';
import { mineKindFor } from './islandFacts';
import { adviceToShipOnlyFood, type Voyage } from './seaVoyage';

/** `settling`: what the island needs next, whatever the ship carries; null if nothing. */
export function adviceOnceSupplied(state: GameState, data: GameData, voyage: Voyage, islandId: IslandId, settling: Advice | null, shipOnlyFoodText?: string): Advice | null {
  return isWaitingForMaterials(state, data, islandId, settling) ? settling : adviceToShipOnlyFood(voyage, shipOnlyFoodText);
}

function isWaitingForMaterials(state: GameState, data: GameData, islandId: IslandId, settling: Advice | null): boolean {
  if (settling?.action?.kind === 'loadShip') {
    return settling.action.resources.some((resource) => resource === 'wood' || resource === 'stone');
  }
  const mineKind = mineKindFor(islandId);
  const cannotPayFor = (kind: BuildingKind) => !findConstructionPayer(state, data, kind, islandId).canPay;
  return settling?.id === 'shipBringsSupplies' && (cannotPayFor('cottage') || (mineKind !== null && cannotPayFor(mineKind)));
}
