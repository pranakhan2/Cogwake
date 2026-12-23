// Goods for an overseas island come by ship: the advice is to put them on
// the ship's load if they are not on it, to take them off the load for the
// way back if they are on both (the ship would bring them straight back),
// and otherwise to wait for the ship. The same goes the other way: goods an
// island ran out of after shipping them all overseas can come back.

import type { GameData, ResourceKind } from '../../game-data';
import { seaRoutesUsingHarbour, type GameState, type IslandId } from '../../simulation';
import { directionIslandNames, manifestWithout, otherDirection } from '../queries/seaRouteManifest';
import { guidanceText, harbourText, resourceWords } from '../text';
import { problem, step, waiting } from './adviceTones';
import type { Advice } from './adviceTypes';
import { storedOnIsland, storehousesOf, theIslandWords } from './islandFacts';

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
  const backwards = otherDirection(direction);
  if (route.manifests[backwards].includes(resource)) {
    // Loaded both ways, the ship unloads the goods here and carries them straight back.
    const { from, to } = directionIslandNames(state, route, direction);
    const text = harbourText.goingBothWaysHitch(data.resources[resource].displayName, from, to);
    return problem(
      'goodsGoingBothWays',
      text,
      { kind: 'loadShip', seaRouteId: route.id, direction: backwards, resources: manifestWithout(route, backwards, resource) },
      harbour.id,
    );
  }
  return waiting('shipBringsSupplies', words.onItsWay);
}

/**
 * The island is out of the goods but another island it trades with by sea
 * holds some (all of it went out on the ship, say): have the ship bring
 * them back. Null if no sea route serves the island or nowhere else has any.
 */
export function adviceToShipBack(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind, wantedName: string): Advice | null {
  const harbour = storehousesOf(state, data, islandId).find((storehouse) => storehouse.kind === 'harbour');
  const route = harbour === undefined ? undefined : seaRoutesUsingHarbour(state, harbour.id)[0];
  if (route === undefined || harbour === undefined) {
    return null;
  }
  const otherHarbourId = route.originHarbourId === harbour.id ? route.destinationHarbourId : route.originHarbourId;
  const otherIslandId = state.buildings[otherHarbourId]?.islandId;
  if (otherIslandId === undefined || storedOnIsland(state, data, otherIslandId, resource) < 1) {
    return null;
  }
  const goods = resourceWords(data, resource);
  return adviceToShipIn(state, data, islandId, resource, { toLoad: guidanceText.shipHomeLoad(theIslandWords(state, otherIslandId), goods, wantedName), onItsWay: guidanceText.shipBringsSupplies(goods, wantedName) });
}
