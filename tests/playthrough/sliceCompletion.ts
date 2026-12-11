// The checks every playthrough test shares: the slice can be completed on
// every seed within a generous time, and the first milestone comes early.
// Run the tests with PRINT_PLAYTHROUGH=1 to see each timeline.

import { expect, it } from 'vitest';
import { PlaythroughGame } from './playthroughGame';
import { type PlayerStep, playThrough } from './scriptedPlayer';
import { describeTimeline } from './timelineReport';

export const seedsToPlay = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
/** The scripted players finish in 16 to 22 minutes and a goal-card follower in 21 to 25; allow twice the upper end of a slower player's 30. */
export const generousTimeLimitSeconds = 60 * 60;
/** The first milestone should come within about two minutes; this allows for slower players. */
const longestFirstMilestoneSeconds = 4 * 60;

export function itCompletesTheSliceOnEverySeed(plan: () => PlayerStep[]): void {
  it.each(seedsToPlay)('can be completed on seed %i', (seed) => {
    const timeline = playThrough(new PlaythroughGame(seed), plan(), { timeLimitSeconds: generousTimeLimitSeconds });
    if (import.meta.env.PRINT_PLAYTHROUGH !== undefined) {
      console.log(describeTimeline(timeline));
    }
    expect(timeline.stuckOn, describeTimeline(timeline)).toBeNull();
    expect(timeline.finishedAtSeconds).not.toBeNull();
    expect(timeline.milestones[0]?.completedAtSeconds ?? Infinity).toBeLessThanOrEqual(longestFirstMilestoneSeconds);
  });
}
