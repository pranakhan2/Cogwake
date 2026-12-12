// A compact description of the world for the diagnostic report: enough for a
// developer to see at a glance what the player had built and what was stuck,
// without reading the whole save.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { currentMilestone, currentSaveFormatVersion, islandStorageTotals } from '../state/simulationQueries';
import {
  buildingLabel,
  buildingsOf,
  constructionOf,
  gameSecondsAt,
  islandsOf,
  seaRoutesOf,
  shortId,
  workersOf,
} from '../state/stateAccess';
import { landStockLines } from '../tabs/land/landStockRows';
import { summariseTransport, type TransportSummary } from './transportSummary';

export interface StateSummary {
  readonly seed: number;
  readonly tick: number;
  readonly gameSeconds: number;
  readonly saveFormatVersion: number;
  readonly completedMilestones: readonly string[];
  readonly currentMilestone: string | null;
  readonly currentMilestoneProgress: string | null;
  readonly islands: readonly IslandSummary[];
  readonly transport: TransportSummary;
  readonly seaRoutes: readonly string[];
  /** Each producer that works the land: what is left in its reach and whether it will hold. */
  readonly landStock: readonly string[];
}

export interface IslandSummary {
  readonly name: string;
  readonly storage: Record<string, number>;
  readonly buildingsByKind: Record<string, number>;
  readonly workers: number;
  readonly jobless: number;
  readonly hungry: number;
  readonly constructionSites: readonly string[];
  readonly stalledProducers: readonly string[];
}

export function summariseState(state: GameState, data: GameData): StateSummary {
  const progress = state.progression?.currentMilestoneProgress ?? null;
  return {
    seed: state.seed,
    tick: state.tick,
    gameSeconds: gameSecondsAt(data, state.tick),
    saveFormatVersion: currentSaveFormatVersion,
    completedMilestones: [...(state.progression?.completedMilestoneIds ?? [])],
    currentMilestone: currentMilestone(state, data)?.id ?? null,
    currentMilestoneProgress: progress === null ? null : `${progress.achieved} of ${progress.required}`,
    islands: islandsOf(state).map((island) => summariseIsland(state, data, island.id, island.name)),
    transport: summariseTransport(state, data),
    seaRoutes: seaRoutesOf(state).map(
      (route) =>
        `${shortId(route.id)}: ${shortId(route.originHarbourId)} → ${shortId(route.destinationHarbourId)}; out [${route.manifests.outbound.join(', ')}], back [${route.manifests.return.join(', ')}]; hold ${JSON.stringify(route.ship.cargo)}`,
    ),
    landStock: landStockLines(state, data),
  };
}

function summariseIsland(state: GameState, data: GameData, islandId: string, name: string): IslandSummary {
  const buildings = buildingsOf(state).filter((building) => building.islandId === islandId);
  const workers = workersOf(state).filter((worker) => worker.islandId === islandId);
  const buildingsByKind: Record<string, number> = {};
  for (const building of buildings) {
    buildingsByKind[building.kind] = (buildingsByKind[building.kind] ?? 0) + 1;
  }
  return {
    name,
    storage: { ...islandStorageTotals(state, data, islandId) },
    buildingsByKind,
    workers: workers.length,
    jobless: workers.filter((worker) => worker.workplaceId === null).length,
    hungry: workers.filter((worker) => state.buildings[worker.homeId]?.housing?.residentsAreFed === false).length,
    constructionSites: buildings.filter((building) => constructionOf(building) !== null).map(buildingLabel),
    stalledProducers: buildings
      .filter((building) => constructionOf(building) === null && (building.production?.stall ?? null) !== null)
      .map((building) => `${buildingLabel(building)}: ${building.production?.stall}`),
  };
}
