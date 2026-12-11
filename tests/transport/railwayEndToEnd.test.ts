import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/simulation/Simulation';
import { buildAt, connect, createHandBuiltWorld } from './handBuiltWorld';

// Every system together: workers who live by the depot ride the train to a
// lumber camp at the far end of the island, and the train brings its wood back.
const forestAtTheFarEnd = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~ff......................~',
  '~ff......................~',
  '~........................~',
  '~........................~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~',
];

describe('a railway at work', () => {
  it('carries commuters to a distant producer and its output back to the depot', () => {
    const state = createHandBuiltWorld(forestAtTheFarEnd);
    const depot = buildAt(state, 'depot', 22, 3);
    depot.storage = { food: 100 };
    buildAt(state, 'lumberCamp', 3, 1);
    buildAt(state, 'cottage', 20, 4);
    const lumberStation = buildAt(state, 'station', 3, 3);
    const depotStation = buildAt(state, 'station', 21, 2);
    connect(state, lumberStation, depotStation);
    const simulation = new Simulation(state);
    const commutersWhoRode = new Set<string>();
    for (let second = 0; second < 600; second += 1) {
      simulation.advance(1);
      for (const worker of Object.values(state.workers)) {
        if (worker.activity.kind === 'ridingTrain') {
          commutersWhoRode.add(worker.id);
        }
      }
    }
    expect(commutersWhoRode.size).toBeGreaterThan(0);
    expect(state.statistics.cargoUnitsDeliveredByTrain).toBeGreaterThan(0);
    expect(depot.storage.wood ?? 0).toBeGreaterThan(0);
  });
});
