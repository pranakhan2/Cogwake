// Goods for an overseas island come by ship: the advice is to put them on
// the ship's load if they are not on it, and otherwise to wait for the ship.

import type { GameData, ResourceKind } from '../../game-data';
import { seaRoutesUsingHarbour, type GameState, type IslandId } from '../../simulation';
import { step, waiting } from './adviceTones';
import type { Advice } from './adviceTypes';
import { storehousesOf } from './islandFacts';

/** What to say when the goods are not yet on the ship's load, and once they are. */
export interface ShippingWords {
  readonly toLoad: string;
  readonly onItsWay: string;
}

/** Goods an overseas island needs: put them on the ship's load if they are not, otherwise wait for the ship. */
export function adviceToShipIn(
  state: GameState,
  data: GameData,
  islandId: IslandId,
  resource: ResourceKind,
  words: ShippingWords,
): Advice {
  const harbour = storehousesOf(state, data, islandId).find((storehouse) => storehouse.kind === 'harbour');
  const route = harbour === undefined ? undefined : seaRoutesUsingHarbour(state, harbour.id)[0];
  if (route === undefined || harbour === undefined) {
    return waiting('shipBringsSupplies', words.onItsWay);
  }
  const direction = route.destinationHarbourId === harbour.id ? 'outbound' : 'return';
  const manifest = route.manifests[direction];
  if (!manifest.includes(resource)) {
    return step('loadShipOutbound', words.toLoad, {
      kind: 'loadShip',
      seaRouteId: route.id,
      direction,
      resources: [...manifest, resource],
    });
  }
  return waiting('shipBringsSupplies', words.onItsWay);
}
