// Whether goods standing in one of an island's stores can ever get to another
// of its buildings: goods across a river with no bridge and no train never do.

import type { GameData } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { servedStationFor } from './islandFacts';
import { isReachableByCart } from './travelReach';

/** Carts can make the trip, however long, or trains call by both. */
export function canSupply(state: GameState, data: GameData, store: Building, destination: Building): boolean {
  return (
    isReachableByCart(state, data, store.tile, destination.tile) ||
    (servedStationFor(state, data, destination) !== null && servedStationFor(state, data, store) !== null)
  );
}
