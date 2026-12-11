// Loading and unloading a ship at a harbour.
//
// Unloading, on arrival: the whole hold goes into the harbour, as far as the
// harbour has room. Whatever does not fit stays aboard and sails back with
// the ship, to be put down at the other harbour (everything in the hold is
// bound for the harbour the ship sails towards).
//
// Loading, on departure: the goods named in the manifest for the direction
// about to be sailed, taken from this harbour's own storage, up to the hold's
// capacity. The listed goods take turns a unit at a time, so a manifest of
// several goods shares the hold fairly instead of filling it with the first.

import type { GameData, ResourceKind } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { storeInBuilding, takeFromBuilding } from '../economy/buildingStorage';
import { recordDeliveryToStorehouse, recordGoodsLanded } from '../economy/deliveryStatistics';
import { addAmounts, amountOf, positiveEntriesOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import type { Ship } from './seaRouteState';

/** The most of one resource loaded in a single turn while sharing out the hold. */
const unitsPerLoadingTurn = 1;

export function unloadShipInto(state: GameState, data: GameData, ship: Ship, harbour: Building): void {
  const leftOver = storeInBuilding(harbour, ship.cargo, data);
  for (const [resource, quantity] of positiveEntriesOf(ship.cargo)) {
    const landed = quantity - amountOf(leftOver, resource);
    recordDeliveryToStorehouse(state, resource, landed);
    recordGoodsLanded(state, harbour.islandId, landed);
  }
  ship.cargo = leftOver;
}

export function loadShipFrom(data: GameData, ship: Ship, harbour: Building, manifest: readonly ResourceKind[]): void {
  let spaceInHold = data.vehicles.steamship.cargoCapacityUnits - holdUnits(ship);
  let loadedThisRound = true;
  while (spaceInHold > 0 && loadedThisRound) {
    loadedThisRound = false;
    for (const resource of manifest) {
      const taken = takeFromBuilding(harbour, resource, Math.min(unitsPerLoadingTurn, spaceInHold));
      if (taken > 0) {
        ship.cargo = addAmounts(ship.cargo, { [resource]: taken });
        spaceInHold -= taken;
        loadedThisRound = true;
      }
    }
  }
}

export function holdUnits(ship: Ship): number {
  return positiveEntriesOf(ship.cargo).reduce((total, [, quantity]) => total + quantity, 0);
}
