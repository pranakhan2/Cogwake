// One row per workplace and per construction site for the population tab:
// posts filled, who is assigned, who is on site, and why any post is empty.

import type { GameData } from '../../../game-data';
import type { Building, GameState } from '../../../simulation';
import { buildersOnSite, constructionWorkRate, whyPostsAreEmpty, workersOnSite } from '../../state/simulationQueries';
import {
  assignedWorkerIdsOf,
  builderIdsOf,
  buildingLabel,
  buildingsOf,
  constructionOf,
  islandNameOf,
  shortId,
  workerPostsOf,
} from '../../state/stateAccess';

export interface WorkplaceRow {
  readonly buildingId: string;
  readonly building: string;
  readonly island: string;
  readonly posts: string;
  readonly assigned: string;
  readonly onSite: string;
  readonly vacancy: string;
  readonly hasProblem: boolean;
}

const emptyPostsExplanations = {
  nobodyLivesOnIsland: 'nobody lives on this island',
  everyoneEmployed: 'every islander already has a job',
  nobodyCanReach: 'jobless islanders cannot reach it',
} as const;

export function workplaceRows(state: GameState, data: GameData, islandFilter: string): WorkplaceRow[] {
  return buildingsOf(state)
    .filter((building) => islandFilter === 'all' || building.islandId === islandFilter)
    .filter((building) => constructionOf(building) !== null || workerPostsOf(data, building) > 0)
    .map((building) => (constructionOf(building) === null ? workplaceRow(state, data, building) : siteRow(state, data, building)));
}

function workplaceRow(state: GameState, data: GameData, workplace: Building): WorkplaceRow {
  const assigned = assignedWorkerIdsOf(workplace);
  const posts = workerPostsOf(data, workplace);
  const reason = whyPostsAreEmpty(state, data, workplace);
  return {
    buildingId: workplace.id,
    building: buildingLabel(workplace),
    island: islandNameOf(state, workplace.islandId),
    posts: `${assigned.length}/${posts}`,
    assigned: idList(assigned),
    onSite: idList(workersOnSite(state, workplace).map((worker) => worker.id)),
    vacancy: reason === null ? '—' : `${posts - assigned.length} empty: ${emptyPostsExplanations[reason]}`,
    hasProblem: reason === 'nobodyCanReach' || reason === 'nobodyLivesOnIsland',
  };
}

function siteRow(state: GameState, data: GameData, site: Building): WorkplaceRow {
  const builders = builderIdsOf(site);
  const mostBuilders = data.construction?.mostBuildersPerSite ?? builders.length;
  const construction = constructionOf(site);
  const percent = construction === null || construction.workRequiredSeconds <= 0 ? 100 : (100 * construction.workDoneSeconds) / construction.workRequiredSeconds;
  const rate = constructionWorkRate(state, data, site);
  return {
    buildingId: site.id,
    building: `${buildingLabel(site)} [site ${percent.toFixed(0)}%]`,
    island: islandNameOf(state, site.islandId),
    posts: `${builders.length}/${mostBuilders} builders`,
    assigned: idList(builders),
    onSite: idList(buildersOnSite(state, site).map((worker) => worker.id)),
    vacancy: rate <= 0 ? 'no work being done' : `${rate.toFixed(2)} work-s per s`,
    hasProblem: rate <= 0,
  };
}

function idList(ids: readonly string[]): string {
  return ids.length === 0 ? '—' : ids.map(shortId).join(' ');
}
