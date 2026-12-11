// The kinds of step the scripted player's plan is made of: build something
// on the best site it can see, wait for a milestone, lay a railway, open a
// sea route. Each returns 'done' or what it is waiting on, in words.

import { gameData, type BuildingKind, type MilestoneId, type ResourceAmounts } from '../../src/game-data';
import { type Building, type Island, isBuildingUnlocked, type TileCoordinate } from '../../src/simulation';
import { describeAmounts, type PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep, type StepOutcome, waitingOn } from './scriptedPlayer';

export interface BuildingPlan {
  readonly kind: BuildingKind;
  readonly island: (game: PlaythroughGame) => Island;
  /** Acceptable sites, best first. The player tries them in order. */
  readonly sitesBestFirst: (game: PlaythroughGame, sites: readonly TileCoordinate[]) => TileCoordinate[];
  /** Called with the new building, so later steps can refer to it. */
  readonly remember: (building: Building) => void;
}

/** Build one building on the best acceptable site, once it is unlocked and affordable. */
export function buildStep(description: string, plan: BuildingPlan): PlayerStep {
  return {
    description,
    attempt: (game) => {
      if (!isBuildingUnlocked(game.state, gameData, plan.kind)) {
        return waitingOn(`the ${plan.kind} to be unlocked`);
      }
      const island = plan.island(game);
      const sites = plan.sitesBestFirst(game, game.sitesFor(plan.kind, island));
      if (sites.length === 0) {
        return waitingOn(`a site for a ${plan.kind} (none acceptable)`);
      }
      const shortfall = game.shortfallFor(plan.kind, island);
      if (Object.keys(shortfall).length > 0) {
        return waitingOn(`${resourceNames(shortfall)} to build a ${plan.kind}`);
      }
      return placeOnFirstSiteThatWorks(game, plan, sites);
    },
  };
}

function placeOnFirstSiteThatWorks(
  game: PlaythroughGame,
  plan: BuildingPlan,
  sites: readonly TileCoordinate[],
): StepOutcome {
  const refusals: string[] = [];
  for (const site of sites) {
    const result = game.place(plan.kind, site);
    if (result.succeeded) {
      const building = game.building(result.createdId);
      if (building === null) {
        throw new Error(`Placing a ${plan.kind} succeeded but no building was created`);
      }
      plan.remember(building);
      return done;
    }
    refusals.push(result.refusal.reason);
  }
  return waitingOn(`a ${plan.kind} to be accepted (refused: ${[...new Set(refusals)].join(', ')})`);
}

/** Do something once, if it is wanted at all; skip it otherwise. */
export function stepIf(
  description: string,
  isWanted: (game: PlaythroughGame) => boolean,
  step: PlayerStep,
): PlayerStep {
  return {
    description,
    attempt: (game) => (isWanted(game) ? step.attempt(game) : done),
  };
}

export function waitForMilestone(milestoneId: MilestoneId): PlayerStep {
  return {
    description: `wait for the milestone "${milestoneTitle(milestoneId)}"`,
    attempt: (game) =>
      game.hasCompleted(milestoneId)
        ? done
        : waitingOn(`the milestone "${milestoneTitle(milestoneId)}" to complete`),
  };
}

export function waitUntil(
  description: string,
  isReady: (game: PlaythroughGame) => boolean,
  whatItWaitsOn: string,
): PlayerStep {
  return { description, attempt: (game) => (isReady(game) ? done : waitingOn(whatItWaitsOn)) };
}

/** A command the player gives once (a manifest, a route): done if accepted. */
export function commandStep(description: string, give: (game: PlaythroughGame) => StepOutcome): PlayerStep {
  return { description, attempt: give };
}

export function milestoneTitle(milestoneId: MilestoneId): string {
  return gameData.milestones.find((milestone) => milestone.id === milestoneId)?.title ?? milestoneId;
}

function resourceNames(amounts: ResourceAmounts): string {
  return describeAmounts(amounts).replace(/\d+ /g, '');
}
