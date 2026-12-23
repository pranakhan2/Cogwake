// A settled home island on the day First pour is reached: homes, a farm, a
// camp, a quarry and a harbour standing, stores part full, and chapter 1's
// goals complete. Buildings go on the sites the guide would suggest.

import { gameData, type BuildingKind, type ResourceAmounts } from '../../src/game-data';
import type { SitePurpose } from '../../src/interface/guidance/adviceTypes';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { createNewGame, type Building, type GameState, type TileCoordinate } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { homeDepot, homeIsland, ironIsland, requireValue } from '../helpers/testWorld';

const homeStores: ResourceAmounts = { wood: 60, stone: 50, food: 40 };
const harbourStores: ResourceAmounts = { wood: 30, stone: 30, food: 30 };
const firstPourIron = 25;

/** Where chapter 1's iron lies: by the harbour if the smelter went where Ada advises, else in the depot, which on some seeds a river cuts off. */
export type IronStore = 'depot' | 'harbour';

export function startOfChapterTwo(seed: number, ironStore: IronStore = 'depot'): GameState {
  const state = createNewGame(seed);
  state.progression.completedMilestoneIds = gameData.milestones.filter((milestone) => milestone.chapter === 1).map((milestone) => milestone.id);
  const depot = homeDepot(state);
  depot.storage = { ...homeStores, iron: ironStore === 'depot' ? firstPourIron : 0 };
  const byTheDepot: SitePurpose = { kind: 'withinWalkOf', placeIds: [depot.id] };
  const inCartReach: SitePurpose = { kind: 'collectedBy', hubIds: [depot.id] };
  raise(state, 'cottage', byTheDepot);
  raise(state, 'cottage', byTheDepot);
  raise(state, 'farm', inCartReach);
  raise(state, 'farm', inCartReach);
  raise(state, 'lumberCamp', inCartReach);
  raise(state, 'quarry', inCartReach);
  const harbour = raise(state, 'harbour', harbourPurpose(state, depot));
  harbour.storage = { ...harbourStores, iron: ironStore === 'harbour' ? firstPourIron : 0 };
  for (const kind of ['farm', 'lumberCamp'] as const) {
    raise(state, kind, { kind: 'collectedBy', hubIds: [harbour.id] }, 'ifThereIsRoom');
  }
  return state;
}

/** Where the depot's carts reach the shore, else (as the guide falls back) facing the iron island. */
function harbourPurpose(state: GameState, depot: Building): SitePurpose {
  const byCart: SitePurpose = { kind: 'collectedBy', hubIds: [depot.id] };
  const reaches = sitesFor(state, 'harbour', byCart).length > 0;
  return reaches ? byCart : { kind: 'nearTile', tile: ironIsland(state).centreTile };
}

function sitesFor(state: GameState, kind: BuildingKind, purpose: SitePurpose): readonly TileCoordinate[] {
  return suggestedSites(state, gameData, { kind: 'build', buildingKind: kind, islandId: homeIsland(state).id, purpose });
}

/** Stands complete at once, with nobody living there yet: settlers arrive as in play. */
function raise(state: GameState, kind: BuildingKind, purpose: SitePurpose): Building;
function raise(state: GameState, kind: BuildingKind, purpose: SitePurpose, ifThereIsRoom: 'ifThereIsRoom'): Building | null;
function raise(state: GameState, kind: BuildingKind, purpose: SitePurpose, ifThereIsRoom?: 'ifThereIsRoom'): Building | null {
  const [site] = sitesFor(state, kind, purpose);
  if (site === undefined && ifThereIsRoom === 'ifThereIsRoom') {
    return null;
  }
  return constructBuilding(state, gameData, kind, requireValue(site, `a site for a ${kind}`));
}
