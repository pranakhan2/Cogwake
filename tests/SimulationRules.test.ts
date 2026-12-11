// The economy, population and progression systems working together through
// the Simulation, on a small hand-made island with no railway.

import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/simulation/Simulation';
import { build, createSmallWorld, residentsOf } from './helpers/smallWorld';

describe('Simulation rules working together', () => {
  it('the first wood reaches the depot before there is a railway, and completes First timber', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 10, 10, { wood: 60, food: 20 });
    const cottage = build(state, 'cottage', 12, 10);
    const lumberCamp = build(state, 'lumberCamp', 13, 12);
    const simulation = new Simulation(state);

    simulation.advance(1);
    expect(residentsOf(state, cottage).map((worker) => worker.workplaceId)).toContain(lumberCamp.id);
    expect(cottage.housing?.residentsAreFed).toBe(true);

    for (let second = 0; second < 300 && !state.progression.completedMilestoneIds.includes('firstTimber'); second += 1) {
      simulation.advance(1);
    }
    expect(state.statistics.resourcesDeliveredToStorehouses.wood).toBeGreaterThanOrEqual(20);
    expect(depot.storage.wood).toBeGreaterThanOrEqual(60 + 20 - 2);
    expect(state.progression.completedMilestoneIds).toEqual(['firstTimber']);
  });

  it('is deterministic: the same start gives the same world', () => {
    const runOnce = () => {
      const state = createSmallWorld();
      build(state, 'depot', 10, 10, { food: 20 });
      build(state, 'cottage', 12, 10);
      build(state, 'lumberCamp', 13, 12);
      build(state, 'farm', 8, 9);
      const simulation = new Simulation(state);
      for (let second = 0; second < 120; second += 1) {
        simulation.advance(1);
      }
      return JSON.stringify(state);
    };
    expect(runOnce()).toBe(runOnce());
  });
});
