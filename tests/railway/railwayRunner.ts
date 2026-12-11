// Runs a railway tick by tick for tests, optionally checking after every
// tick that it is still valid (see railwayIntegrity).

import type { RailwayEvent } from '../../src/simulation/railway/railwayEvents';
import { findRailwayProblems } from '../../src/simulation/railway/railwayIntegrity';
import type { Railway } from '../../src/simulation/railway/railwayState';
import { advanceRailway } from '../../src/simulation/railway/trainMovement';
import { settings } from './railwayTestGround';

export const secondsPerTick = 0.1;

export function runRailway(railway: Railway, seconds: number, onTick: (events: RailwayEvent[], tick: number) => void = () => {}): RailwayEvent[] {
  const allEvents: RailwayEvent[] = [];
  const ticks = Math.round(seconds / secondsPerTick);
  for (let tick = 0; tick < ticks; tick += 1) {
    const events = advanceRailway(railway, settings, secondsPerTick);
    allEvents.push(...events);
    onTick(events, tick);
  }
  return allEvents;
}

/** Runs and throws at the first tick after which the railway is not valid. */
export function runRailwayChecked(railway: Railway, seconds: number): RailwayEvent[] {
  return runRailway(railway, seconds, (_events, tick) => {
    const problems = findRailwayProblems(railway, settings);
    if (problems.length > 0) {
      throw new Error(`Railway invalid after tick ${tick}: ${JSON.stringify(problems)}`);
    }
  });
}
