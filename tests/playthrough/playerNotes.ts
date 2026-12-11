// What the scripted player remembers while it plays: the buildings it has
// placed, by the part each plays in its plan, and the routes it has opened;
// and the things it looks up about them.

import { gameData } from '../../src/game-data';
import type { Building, BuildingId, Island } from '../../src/simulation';
import { stepIfStillNeededAfter } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import type { PlayerStep } from './scriptedPlayer';
import { isInsideReachOf } from './siteFinding';

/** How long the player watches a new workplace before deciding nobody can get there. */
const secondsToWatchForWorkers = 60;

/** The places the player keeps track of, by the part they play in the plan. */
export type PlaceRole =
  | 'lumberCamp'
  | 'firstCottage'
  | 'farm'
  | 'secondCottage'
  | 'thirdCottage'
  | 'secondFarm'
  | 'secondLumberCamp'
  | 'quarry'
  | 'distantProducer'
  | 'distantStation'
  | 'depotStation'
  | 'workersCottage'
  | 'homeHarbour'
  | 'ironHarbour'
  | 'harbourStation'
  | 'ironCottage'
  | 'ironMine'
  | 'smelter'
  | 'smelterCottage'
  | 'ironDepot'
  | 'ironDepotStation'
  | 'ironHarbourStation'
  | 'ironDepotCottage';

/** What the player remembers having built, and the routes it opened. */
export class PlayerNotes {
  private readonly buildingIds = new Map<PlaceRole, BuildingId>();
  trainLineId: string | null = null;
  seaRouteId: string | null = null;

  remember(role: PlaceRole): (building: Building) => void {
    return (building) => {
      this.buildingIds.set(role, building.id);
    };
  }

  find(game: PlaythroughGame, role: PlaceRole): Building | null {
    return game.building(this.buildingIds.get(role) ?? null);
  }

  /** For steps that come after the one that built it; a missing building is a broken plan. */
  get(game: PlaythroughGame, role: PlaceRole): Building {
    const building = this.find(game, role);
    if (building === null) {
      throw new Error(`The player has no ${role} yet`);
    }
    return building;
  }
}

/** Unemployed workers ride the train to a job when they can; a cottage is only needed when none come. */
export function whenStillShortOfWorkers(
  notes: PlayerNotes,
  workplaceRole: PlaceRole,
  buildCottage: PlayerStep,
): PlayerStep {
  return stepIfStillNeededAfter(
    `if the ${workplaceRole} is still short of workers after a minute, ${buildCottage.description}`,
    secondsToWatchForWorkers,
    (game) => {
      const workplace = notes.get(game, workplaceRole);
      return workplace.assignedWorkerIds.length < gameData.buildings[workplace.kind].workerPosts;
    },
    buildCottage,
  );
}

// What the player can see

export function homeDepot(game: PlaythroughGame): Building {
  const [depot] = game.buildingsOf('depot', game.homeIsland());
  if (depot === undefined) {
    throw new Error('The home island has no depot');
  }
  return depot;
}

export function isServedByAnyStorehouse(game: PlaythroughGame, building: Building): boolean {
  const island: Island = game.state.islands[building.islandId] ?? game.homeIsland();
  return [...game.buildingsOf('depot', island), ...game.buildingsOf('harbour', island)].some((storehouse) =>
    isInsideReachOf(storehouse, building.tile),
  );
}
