// A scripted player: works through a plan of small named steps, one at a
// time, looking at the game once a second as a human would. A step either
// gets done or says what it is waiting on. The player records a timeline of
// when each milestone completed and what it spent its time waiting for.

import { gameData, type MilestoneId } from '../../src/game-data';
import type { PlaythroughGame } from './playthroughGame';

export type StepOutcome = { readonly kind: 'done' } | { readonly kind: 'waiting'; readonly waitingOn: string };

export interface PlayerStep {
  /** What the player is doing, in the words they would use. */
  readonly description: string;
  /** Tries the step now. Must only submit commands and read the game. */
  readonly attempt: (game: PlaythroughGame) => StepOutcome;
}

/**
 * What the player means to do: steps in order, and chores seen to at every
 * look before the next step (like fixing a building no cart reaches). A
 * chore never holds up the plan; when one gets something done it is
 * recorded among the steps.
 */
export interface PlayerPlan {
  readonly steps: readonly PlayerStep[];
  readonly chores: readonly PlayerStep[];
}

export const done: StepOutcome = { kind: 'done' };

export function waitingOn(reason: string): StepOutcome {
  return { kind: 'waiting', waitingOn: reason };
}

/** A stretch of game time the player spent waiting on one thing. */
export interface Wait {
  readonly waitingOn: string;
  readonly seconds: number;
}

export interface MilestoneRecord {
  readonly milestoneId: MilestoneId;
  /** Game time at which the milestone completed, or null if it never did. */
  readonly completedAtSeconds: number | null;
  /** What the player waited on while this milestone was the current one, longest first. */
  readonly waits: readonly Wait[];
}

export interface StepRecord {
  readonly description: string;
  readonly doneAtSeconds: number;
}

export interface Timeline {
  readonly seed: number;
  readonly milestones: readonly MilestoneRecord[];
  readonly steps: readonly StepRecord[];
  /** Game time at which the last milestone completed, or null if the slice was not finished. */
  readonly finishedAtSeconds: number | null;
  /** The step the player was on when time ran out; null if the slice was finished. */
  readonly stuckOn: string | null;
}

/** A human glances at the game and acts a few times a minute at least; one look a second is generous. */
const secondsBetweenLooks = 1;
/** A player who has just built something often builds the next thing straight away. */
const mostStepsPerLook = 3;

/** The scripted plans play the first chapter, up to its last goal. */
const lastGoalPlayed: MilestoneId = 'firstPour';
const chapterPlayed = gameData.milestones.filter((milestone) => milestone.chapter === 1);

export interface PlaythroughOptions {
  readonly timeLimitSeconds: number;
  /** If set, the player saves, closes and reopens the game at each of these game times. */
  readonly reloadAtSeconds?: readonly number[];
  /** If set, called after every look the player takes (each second of game time); 'stop' ends the playthrough there. */
  readonly afterEachSecond?: (game: PlaythroughGame) => 'stop' | 'continue';
}

export function playThrough(game: PlaythroughGame, { steps: plan, chores }: PlayerPlan, options: PlaythroughOptions): Timeline {
  const { timeLimitSeconds, reloadAtSeconds = [] } = options;
  const steps: StepRecord[] = [];
  const waitsByMilestone = new Map<MilestoneId, Map<string, number>>();
  const completedAt = new Map<MilestoneId, number>();
  let nextStepIndex = 0;
  let currentWait = 'nothing';

  while (game.elapsedSeconds < timeLimitSeconds && !game.hasCompleted(lastGoalPlayed)) {
    for (const chore of chores) {
      if (chore.attempt(game).kind === 'done') {
        steps.push({ description: chore.description, doneAtSeconds: game.elapsedSeconds });
      }
    }
    for (let stepsThisLook = 0; stepsThisLook < mostStepsPerLook; stepsThisLook += 1) {
      const step = plan[nextStepIndex];
      if (step === undefined) {
        currentWait = 'the plan has run out of steps';
        break;
      }
      const outcome = step.attempt(game);
      if (outcome.kind === 'waiting') {
        currentWait = outcome.waitingOn;
        break;
      }
      steps.push({ description: step.description, doneAtSeconds: game.elapsedSeconds });
      nextStepIndex += 1;
      currentWait = 'nothing';
    }
    const milestoneBefore = game.currentMilestoneId();
    for (let second = 0; second < secondsBetweenLooks; second += 1) {
      game.waitOneSecond();
    }
    if (milestoneBefore !== null) {
      addWait(waitsByMilestone, milestoneBefore, currentWait, secondsBetweenLooks);
    }
    recordCompletions(game, completedAt);
    if (options.afterEachSecond?.(game) === 'stop') {
      break;
    }
    if (reloadAtSeconds.includes(game.elapsedSeconds)) {
      game.saveAndReload();
    }
  }

  const milestones = chapterPlayed.map((milestone) => ({
    milestoneId: milestone.id,
    completedAtSeconds: completedAt.get(milestone.id) ?? null,
    waits: longestFirst(waitsByMilestone.get(milestone.id)),
  }));
  const finished = game.hasCompleted(lastGoalPlayed);
  return {
    seed: game.state.seed,
    milestones,
    steps,
    finishedAtSeconds: finished ? (milestones[milestones.length - 1]?.completedAtSeconds ?? null) : null,
    stuckOn: finished ? null : `${plan[nextStepIndex]?.description ?? 'end of plan'} (waiting on ${currentWait})`,
  };
}

function addWait(
  waitsByMilestone: Map<MilestoneId, Map<string, number>>,
  milestoneId: MilestoneId,
  waitingOn: string,
  seconds: number,
): void {
  const waits = waitsByMilestone.get(milestoneId) ?? new Map<string, number>();
  waits.set(waitingOn, (waits.get(waitingOn) ?? 0) + seconds);
  waitsByMilestone.set(milestoneId, waits);
}

function recordCompletions(game: PlaythroughGame, completedAt: Map<MilestoneId, number>): void {
  for (const milestoneId of game.state.progression.completedMilestoneIds) {
    if (!completedAt.has(milestoneId)) {
      completedAt.set(milestoneId, game.elapsedSeconds);
    }
  }
}

function longestFirst(waits: Map<string, number> | undefined): Wait[] {
  return [...(waits ?? new Map<string, number>()).entries()]
    .map(([waitingOn, seconds]) => ({ waitingOn, seconds }))
    .sort((first, second) => second.seconds - first.seconds);
}
