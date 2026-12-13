// The sea route between the islands as the guidance sees it, a voyage
// with an outward and a homeward direction, and the taps that set what the
// ship loads each way.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import { islandStorageTotals, seaRoutesUsingHarbour, type GameState, type SeaRoute, type SeaRouteDirection } from '../../simulation';
import { guidanceText, resourceListWords } from '../text';
import { step } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { buildingsOfKind, homeIslandId, ironIslandId } from './islandFacts';

/**
 * Once the iron island has the wood and stone for what it must still build,
 * it needs only food. Trains keep the home harbour stocked with a hold load
 * of everything the ship takes out, so shipping wood and stone too would
 * crowd food out of the hold and drain the depot the smelter is paid from.
 */
export function adviceToShipOnlyFood(voyage: Voyage, text: string = guidanceText.shipOnlyFood): Advice | null {
  const outwardLoad = voyage.route.manifests[voyage.outward];
  if (!outwardLoad.includes('wood') && !outwardLoad.includes('stone')) {
    return null;
  }
  return step('shipOnlyFood', text, {
    kind: 'loadShip',
    seaRouteId: voyage.route.id,
    direction: voyage.outward,
    resources: outwardLoad.filter((resource) => resource !== 'wood' && resource !== 'stone'),
  });
}

/**
 * While the iron island still lacks wood or stone: ship food and only the
 * materials it is short of, so a hold of what it has plenty of (which its
 * harbour may have no room left for) does not keep out what it needs. Null
 * if the ship loads just that already.
 */
export function adviceToShipWhatIsShort(state: GameState, data: GameData, voyage: Voyage): Advice | null {
  const stored = islandStorageTotals(state, data, ironIslandId);
  const needed = materialsStillNeededOverseas(state, data);
  const short = (Object.keys(needed) as ResourceKind[]).filter((resource) => (stored[resource] ?? 0) < (needed[resource] ?? 0));
  const wanted: ResourceKind[] = ['food', ...short];
  const manifest = voyage.route.manifests[voyage.outward];
  if (manifest.length === wanted.length && wanted.every((resource) => manifest.includes(resource))) {
    return null;
  }
  return step('loadShipOutbound', guidanceText.shipWhatIsShort(resourceListWords(data, wanted)), {
    kind: 'loadShip',
    seaRouteId: voyage.route.id,
    direction: voyage.outward,
    resources: wanted,
  });
}

/** The buildings the iron island raises from its own stores before it can dig: a cottage for the miners, then the mine. */
const firstBuildingsOverseas: readonly BuildingKind[] = ['cottage', 'ironMine'];

/** True when the iron island's stores hold the wood and stone for whichever of its first buildings it still lacks. */
export function ironIslandHasMaterials(state: GameState, data: GameData): boolean {
  const stored = islandStorageTotals(state, data, ironIslandId);
  return (Object.entries(materialsStillNeededOverseas(state, data)) as [ResourceKind, number][]).every(([resource, quantity]) => (stored[resource] ?? 0) >= quantity);
}

/** The wood and stone the iron island's first buildings still to be raised cost between them. */
function materialsStillNeededOverseas(state: GameState, data: GameData): Partial<Record<ResourceKind, number>> {
  const stillToBuild = firstBuildingsOverseas.filter((kind) => buildingsOfKind(state, ironIslandId, kind).length === 0);
  const needed: Partial<Record<ResourceKind, number>> = {};
  for (const kind of stillToBuild) {
    for (const [resource, quantity] of Object.entries(data.buildings[kind].constructionCost) as [ResourceKind, number][]) {
      needed[resource] = (needed[resource] ?? 0) + quantity;
    }
  }
  return needed;
}

/** The sea route between the islands, and which direction sails each way. */
export interface Voyage {
  readonly route: SeaRoute;
  readonly homeHarbourId: string;
  readonly ironHarbourId: string;
  readonly outward: SeaRouteDirection;
  readonly homeward: SeaRouteDirection;
}

export function voyageToIronIsland(state: GameState): Voyage | null {
  for (const harbour of buildingsOfKind(state, homeIslandId, 'harbour')) {
    for (const route of seaRoutesUsingHarbour(state, harbour.id)) {
      const startsAtHome = route.originHarbourId === harbour.id;
      const otherEndId = startsAtHome ? route.destinationHarbourId : route.originHarbourId;
      if (state.buildings[otherEndId]?.islandId === ironIslandId) {
        return {
          route,
          homeHarbourId: harbour.id,
          ironHarbourId: otherEndId,
          outward: startsAtHome ? 'outbound' : 'return',
          homeward: startsAtHome ? 'return' : 'outbound',
        };
      }
    }
  }
  return null;
}

/** A tap that adds the missing goods to what the ship loads in that direction; null if it loads them all. */
export function adviceToLoad(
  data: GameData,
  voyage: Voyage,
  direction: SeaRouteDirection,
  wanted: readonly ResourceKind[],
  id: 'loadShipOutbound' | 'loadShipReturn',
  describe: (goods: string) => string,
): Advice | null {
  const manifest = voyage.route.manifests[direction];
  const missing = wanted.filter((resource) => !manifest.includes(resource));
  if (missing.length === 0) {
    return null;
  }
  return step(id, describe(resourceListWords(data, missing)), {
    kind: 'loadShip',
    seaRouteId: voyage.route.id,
    direction,
    resources: [...manifest, ...missing],
  });
}

