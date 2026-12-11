// The kinds of step the scripted player's plan is made of: build something
// on the best site it can see, wait for a milestone, lay a railway, open a
// sea route. Each returns 'done' or what it is waiting on, in words.

import { gameData, type BuildingKind, type MilestoneId, type ResourceAmounts } from '../../src/game-data';
import { type Building, type Island, isBuildingUnlocked, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep, type StepOutcome, waitingOn } from './scriptedPlayer';
import { cutOffTest } from './serviceGuard';

/** How many of the best sites the player checks on the overlay before choosing. */
const sitesCheckedForCutOffs = 12;

export interface BuildingPlan {
  readonly kind: BuildingKind;
  readonly island: (game: PlaythroughGame) => Island;
  /** Acceptable sites, best first. The player tries them in order. */
  readonly sitesBestFirst: (game: PlaythroughGame, sites: readonly TileCoordinate[]) => TileCoordinate[];
  /** Called with the new building, so later steps can refer to it. */
  readonly remember: (building: Building) => void;
}

/**
 * Build one building on the best acceptable site, once it is unlocked and
 * affordable. While saving up, the player keeps the site they picked rather
 * than surveying the island again every time they look; they look for
 * another only if that site stops being accepted.
 */
export function buildStep(description: string, plan: BuildingPlan): PlayerStep {
  let pickedSite: TileCoordinate | null = null;
  return {
    description,
    attempt: (game) => {
      if (!isBuildingUnlocked(game.state, gameData, plan.kind)) {
        return waitingOn(`the ${plan.kind} to be unlocked`);
      }
      const sites = pickedSite !== null ? [pickedSite] : surveySites(game, plan);
      if (sites.length === 0) {
        return waitingOn(`a site for a ${plan.kind} (none acceptable)`);
      }
      const attempt = placeOnFirstSiteThatWorks(game, plan, sites);
      pickedSite = attempt.savingUpFor;
      return attempt.outcome;
    },
  };
}

/** The acceptable sites, best first, leaving out the best few that would cut something off (see serviceGuard). */
function surveySites(game: PlaythroughGame, plan: BuildingPlan): TileCoordinate[] {
  const island = plan.island(game);
  const ranked = plan.sitesBestFirst(game, game.sitesFor(plan.kind, island));
  const cutsOff = cutOffTest(game, island.id);
  const safe = ranked.slice(0, sitesCheckedForCutOffs).filter((site) => !cutsOff(site));
  return safe.length > 0 ? [...safe, ...ranked.slice(sitesCheckedForCutOffs)] : ranked;
}

interface PlacementAttempt {
  readonly outcome: StepOutcome;
  /** The site the player is saving up to build on, if the island cannot pay yet. */
  readonly savingUpFor: TileCoordinate | null;
}

function placeOnFirstSiteThatWorks(
  game: PlaythroughGame,
  plan: BuildingPlan,
  sites: readonly TileCoordinate[],
): PlacementAttempt {
  const refusals: string[] = [];
  for (const site of sites) {
    const result = game.place(plan.kind, site);
    if (result.succeeded) {
      const building = game.building(result.createdId);
      if (building === null) {
        throw new Error(`Placing a ${plan.kind} succeeded but no building was created`);
      }
      plan.remember(building);
      return { outcome: done, savingUpFor: null };
    }
    if (result.refusal.reason === 'cannotAfford') {
      const missing = resourceNames(result.refusal.missingResources);
      return { outcome: waitingOn(`${missing} to build a ${plan.kind}`), savingUpFor: site };
    }
    refusals.push(result.refusal.reason);
  }
  const refused = [...new Set(refusals)].join(', ');
  return { outcome: waitingOn(`a ${plan.kind} to be accepted (refused: ${refused})`), savingUpFor: null };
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

/**
 * Gives the game `graceSeconds` to sort something out by itself (workers
 * finding a job by train, say); if it is still needed after that, does `step`.
 */
export function stepIfStillNeededAfter(
  description: string,
  graceSeconds: number,
  isNeeded: (game: PlaythroughGame) => boolean,
  step: PlayerStep,
): PlayerStep {
  let firstLookSeconds: number | null = null;
  return {
    description,
    attempt: (game) => {
      if (!isNeeded(game)) {
        return done;
      }
      firstLookSeconds ??= game.elapsedSeconds;
      if (game.elapsedSeconds - firstLookSeconds < graceSeconds) {
        return waitingOn(`a moment to see whether it is still needed: ${description}`);
      }
      return step.attempt(game);
    },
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

/**
 * Wait for the milestone, meanwhile keeping an eye out: the side step is
 * tried every time the player looks until it is done, without holding up
 * the milestone. What the player waits on is the side step's wait while it
 * is acting, else the milestone.
 */
export function waitForMilestoneWatching(milestoneId: MilestoneId, sideStep: PlayerStep): PlayerStep {
  const milestone = waitForMilestone(milestoneId);
  let sideStepDone = false;
  return {
    description: milestone.description,
    attempt: (game) => {
      const outcome = milestone.attempt(game);
      if (outcome.kind === 'done' || sideStepDone) {
        return outcome;
      }
      const side = sideStep.attempt(game);
      sideStepDone = side.kind === 'done';
      return side.kind === 'waiting' && side.waitingOn !== '' ? side : outcome;
    },
  };
}

/** A step taken only once it has been needed for `graceSeconds` in a row; until then the player just watches (an empty wait). */
export function wheneverNeededFor(graceSeconds: number, isNeeded: (game: PlaythroughGame) => boolean, step: PlayerStep): PlayerStep {
  let neededSinceSeconds: number | null = null;
  return {
    description: step.description,
    attempt: (game) => {
      if (!isNeeded(game)) {
        neededSinceSeconds = null;
        return waitingOn('');
      }
      neededSinceSeconds ??= game.elapsedSeconds;
      return game.elapsedSeconds - neededSinceSeconds < graceSeconds ? waitingOn('') : step.attempt(game);
    },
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

/** The milestone's id names it well enough for a timeline; its title is the interface's wording. */
export function milestoneTitle(milestoneId: MilestoneId): string {
  return milestoneId;
}

/** The goods that are short, without amounts, so waits on the same goods add up. */
function resourceNames(amounts: ResourceAmounts): string {
  return Object.keys(amounts).join(', ');
}
