// The world preview's railway scenario (world-preview.html?scenario=railway)
// is built straight from the rules modules, so it must come out as a sound
// railway: a first loop and side loops, stations and trains, nothing wrong
// with the network.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { createRailwayScenario, railwayScenarioData } from '../../src/presentation/preview/railwayScenario';
import { findNetworkProblems } from '../../src/simulation';
import { requireValue } from '../helpers/testWorld';

/** The seed the world preview opens with. */
const previewSeed = 7;

describe('the railway scenario', () => {
  it('lays a sound railway with stations and trains on the preview seed', () => {
    const scenario = createRailwayScenario(previewSeed, railwayScenarioData(gameData));
    const railway = requireValue(scenario.state.railways[scenario.homeIslandId], 'home railway');
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(Object.keys(railway.stations).length).toBeGreaterThan(0);
    expect(Object.keys(railway.trains).length).toBeGreaterThan(1);
  });
});
