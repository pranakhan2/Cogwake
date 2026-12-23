// How long the first chapter takes a player who simply follows the goal
// card: a line per seed with the game minutes each goal took and the total.
// The bounds are generous on purpose. They catch a chapter that has become
// a slog, not a change of a few minutes; read the printed lines for those.

import { gameData, type MilestoneId } from '../../src/game-data';

/** GAME_DESIGN.md section 9 aims at 40 to 50 minutes; twice the upper end. */
export const longestChapterMinutes = 100;
/** No one goal should take as long as the whole chapter is meant to. */
export const longestGoalMinutes = 40;

const goals: readonly MilestoneId[] = gameData.milestones.filter((milestone) => milestone.chapter === 1).map((milestone) => milestone.id);

export interface Pacing {
  readonly minutesPerGoal: ReadonlyMap<MilestoneId, number>;
  readonly totalMinutes: number;
}

/** Each goal is timed from the one before it. Goals never reached are left out. */
export function pacingOf(completedAtSeconds: ReadonlyMap<string, number>): Pacing {
  const minutesPerGoal = new Map<MilestoneId, number>();
  let previousSeconds = 0;
  for (const goal of goals) {
    const seconds = completedAtSeconds.get(goal);
    if (seconds !== undefined) {
      minutesPerGoal.set(goal, (seconds - previousSeconds) / 60);
      previousSeconds = seconds;
    }
  }
  return { minutesPerGoal, totalMinutes: previousSeconds / 60 };
}

export function pacingLine(seed: number, pacing: Pacing): string {
  const perGoal = [...pacing.minutesPerGoal].map(([goal, minutes]) => `${goal} ${minutes.toFixed(1)}`);
  return `Pacing, seed ${seed}: ${pacing.totalMinutes.toFixed(1)} minutes (${perGoal.join(', ')})`;
}
