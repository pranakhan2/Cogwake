// What to call a change in where goods are, from who held them before and
// after: the vocabulary of the movement log (see movementTypes).

import type { HolderSnapshot, MovementEnd } from './holdingsSnapshot';
import type { MovementCause, MovementKind } from './movementTypes';

/** Trains and ships: goods going aboard are loaded, goods coming off are unloaded. Carts are named on their own. */
function isTrainOrShip(end: MovementEnd): boolean {
  return end.role === 'train' || end.role === 'ship';
}

function isHub(end: MovementEnd): boolean {
  return end.role === 'storehouse' || end.role === 'station';
}

export function kindOfPairedMove(source: MovementEnd, destination: MovementEnd): MovementKind {
  if (isTrainOrShip(source) && !isTrainOrShip(destination)) {
    return 'unloaded';
  }
  if (isTrainOrShip(destination) && !isTrainOrShip(source)) {
    return 'loaded';
  }
  if (source.role === 'producer' && (destination.role === 'cart' || isHub(destination))) {
    return 'collected';
  }
  if (destination.role === 'producer' || destination.role === 'cottage') {
    return 'supplied';
  }
  if (destination.role === 'constructionSite') {
    return 'deliveredToSite';
  }
  if (destination.role === 'cart') {
    return 'loadedOntoCart';
  }
  return source.role === 'cart' ? 'unloadedFromCart' : 'transferred';
}

/** A decrease nothing explains: a debug tool's doing, the payment for a new site, works, train or wagons, or goods lost. */
export function unpairedDecreaseKind(cause: MovementCause, newPurchases: readonly HolderSnapshot[], source: MovementEnd): MovementKind {
  if (cause === 'debugTool') {
    return 'removedByDebug';
  }
  return newPurchases.some((purchase) => purchase.key !== source.key) ? 'paidForConstruction' : 'lost';
}

/** An increase nothing explains: a debug tool's doing, the refund of something removed, or goods appearing. */
export function unpairedIncreaseKind(cause: MovementCause, removedHolder: HolderSnapshot | null): MovementKind {
  if (cause === 'debugTool') {
    return 'addedByDebug';
  }
  return removedHolder !== null ? 'refunded' : 'appeared';
}
