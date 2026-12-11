// Writes a playthrough's timeline as text a person can read: when each
// milestone completed, what the player waited on longest meanwhile, and when
// each step of the plan was done.

import { milestoneTitle } from './playerSteps';
import type { Timeline } from './scriptedPlayer';

const longestWaitsShownPerMilestone = 3;

export function describeTimeline(timeline: Timeline): string {
  const outcome = timeline.finishedAtSeconds === null ? 'NOT FINISHED' : `finished at ${clock(timeline.finishedAtSeconds)}`;
  const lines = [`Seed ${timeline.seed}: ${outcome}`];
  if (timeline.stuckOn !== null) {
    lines.push(`  stuck on: ${timeline.stuckOn}`);
  }
  for (const milestone of timeline.milestones) {
    const completed = milestone.completedAtSeconds === null ? 'never' : clock(milestone.completedAtSeconds);
    const waits = milestone.waits
      .slice(0, longestWaitsShownPerMilestone)
      .map((wait) => `${wait.waitingOn} ${wait.seconds}s`)
      .join('; ');
    lines.push(`  ${completed.padStart(6)}  ${milestoneTitle(milestone.milestoneId)} — waited on: ${waits}`);
  }
  for (const step of timeline.steps) {
    lines.push(`      ${clock(step.doneAtSeconds).padStart(6)}  ${step.description}`);
  }
  return lines.join('\n');
}

/** Game time as minutes:seconds. */
export function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
