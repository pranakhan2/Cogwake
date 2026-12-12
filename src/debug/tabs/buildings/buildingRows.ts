// One row per building for the buildings tab: storage against capacity,
// production progress and stall, which storehouses' and stations' carts
// reach it (and how long the trip takes), and construction progress and
// builders for a site.

import type { GameData, ResourceAmounts, ResourceKind } from '../../../game-data';
import type { Building, CartView, GameState } from '../../../simulation';
import { buildersOnSite, cartViewOf, hubsInReach } from '../../state/simulationQueries';
import { placeLabel } from '../../state/transportAccess';
import {
  builderIdsOf,
  buildingLabel,
  buildingsOf,
  constructionOf,
  islandNameOf,
  shortId,
  storageCapacityOf,
  storageOf,
} from '../../state/stateAccess';
import { formatAmount } from '../../movements/formatMovement';

export type BuildingFilter = 'all' | 'stalled' | 'sites' | 'producers' | 'storehouses' | 'cottages';
export const buildingFilters: readonly BuildingFilter[] = ['all', 'stalled', 'sites', 'producers', 'storehouses', 'cottages'];

export interface BuildingRow {
  readonly buildingId: string;
  readonly building: string;
  readonly island: string;
  readonly storage: string;
  readonly production: string;
  readonly stall: string;
  readonly servedBy: string;
  readonly isStalled: boolean;
}

export function buildingRows(state: GameState, data: GameData, islandFilter: string, filter: BuildingFilter): BuildingRow[] {
  const view = cartViewOf(state, data);
  return buildingsOf(state)
    .filter((building) => islandFilter === 'all' || building.islandId === islandFilter)
    .filter((building) => matchesFilter(data, building, filter))
    .map((building) => buildingRow(state, data, view, building));
}

/** A complete producer that is not making progress. */
export function isStalledProducer(building: Building): boolean {
  return constructionOf(building) === null && (building.production?.stall ?? null) !== null;
}

function matchesFilter(data: GameData, building: Building, filter: BuildingFilter): boolean {
  const definition = data.buildings[building.kind];
  switch (filter) {
    case 'all':
      return true;
    case 'stalled':
      return isStalledProducer(building);
    case 'sites':
      return constructionOf(building) !== null;
    case 'producers':
      return (definition?.production ?? null) !== null;
    case 'storehouses':
      return definition?.isStorehouse ?? false;
    case 'cottages':
      return (definition?.housing ?? null) !== null;
  }
}

function buildingRow(state: GameState, data: GameData, view: CartView, building: Building): BuildingRow {
  return {
    buildingId: building.id,
    building: buildingLabel(building),
    island: islandNameOf(state, building.islandId),
    storage: storageText(storageOf(building), storageCapacityOf(data, building)),
    production: constructionOf(building) === null ? productionText(data, building) : constructionText(state, building),
    stall: stallText(building),
    servedBy: servedByText(state, view, building),
    isStalled: isStalledProducer(building),
  };
}

/** The hubs whose carts reach the building, quickest first, with the one-way trip time. */
function servedByText(state: GameState, view: CartView, building: Building): string {
  const place = view.placeById.get(building.id);
  if (place === undefined || place.role === 'other') {
    return '—';
  }
  const hubs = hubsInReach(view, place);
  return hubs.length === 0 ? 'no cart reaches it' : hubs.map((entry) => `${placeLabel(state, entry.hub.id)} ${entry.tripSeconds.toFixed(0)}s`).join(', ');
}

export function storageText(amounts: ResourceAmounts, capacity: number): string {
  const held = (Object.entries(amounts) as Array<[ResourceKind, number]>).filter(([, amount]) => amount > 1e-6);
  return held.length === 0 ? `empty (cap ${capacity})` : held.map(([resource, amount]) => `${resource} ${formatAmount(amount)}/${capacity}`).join(', ');
}

function productionText(data: GameData, building: Building): string {
  const production = building.production;
  const recipe = data.buildings[building.kind]?.production ?? null;
  if (production === null || production === undefined || recipe === null) {
    if (building.housing) {
      const housing = building.housing;
      return `${housing.residentWorkerIds.length} residents, ${housing.residentsAreFed ? `fed ${Math.ceil(housing.fedSecondsRemaining)}s` : 'HUNGRY'}`;
    }
    return '—';
  }
  const percent = recipe.cycleSeconds <= 0 ? 0 : (100 * production.progressSeconds) / recipe.cycleSeconds;
  return `cycle ${percent.toFixed(0)}% of ${recipe.cycleSeconds}s, ${production.completedCycles} done${production.inputsTakenForCurrentCycle ? ', inputs taken' : ''}`;
}

function constructionText(state: GameState, site: Building): string {
  const construction = constructionOf(site);
  if (construction === null) {
    return '—';
  }
  const percent = construction.workRequiredSeconds <= 0 ? 100 : (100 * construction.workDoneSeconds) / construction.workRequiredSeconds;
  const onSite = buildersOnSite(state, site).map((worker) => shortId(worker.id));
  return `site ${percent.toFixed(0)}% (${construction.workDoneSeconds.toFixed(0)}/${construction.workRequiredSeconds}s); builders ${builderIdsOf(site).length}, on site ${onSite.join(' ') || 'none'}`;
}

const stallExplanations: Record<string, string> = {
  noWorkersOnSite: 'no workers on site',
  missingInputs: 'missing inputs',
  outputStorageFull: 'output storage full (not collected)',
  nothingLeftToHarvest: 'nothing left to harvest in reach',
};

function stallText(building: Building): string {
  if (constructionOf(building) !== null) {
    return 'under construction';
  }
  const stall = building.production?.stall ?? null;
  return stall === null ? '—' : (stallExplanations[stall] ?? stall);
}
