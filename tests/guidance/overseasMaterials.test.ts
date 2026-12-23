// Wood and stone are not taken off the ship while the island being settled
// still waits for them, or the goal card would have them taken off and put
// back on by turns for ever. The same rule serves the iron island, the coal
// island and the clay shoals.

import { describe, expect, it } from 'vitest';
import { gameData, type ResourceAmounts } from '../../src/game-data';
import { step, waiting } from '../../src/interface/guidance/adviceBuilders';
import type { Advice } from '../../src/interface/guidance/adviceTypes';
import { adviceOnceSupplied } from '../../src/interface/guidance/overseasMaterials';
import { adviseOnFoothold } from '../../src/interface/guidance/seaGoalAdvice';
import { voyageTo, type Voyage } from '../../src/interface/guidance/seaVoyage';
import { islandIdFor, type GameState, type IslandId } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { Simulation } from '../../src/simulation/Simulation';
import { createGameWithEverythingUnlocked, findFreeTileOfTerrain, homeIsland, requireValue } from '../helpers/testWorld';

const enoughToBuild: ResourceAmounts = { wood: 60, stone: 60, food: 20 };
const everything = ['food', 'wood', 'stone'] as const;

/** A harbour on each shore and a ship carrying food, wood and stone out. */
function settling(islandId: IslandId, farStores: ResourceAmounts): { state: GameState; voyage: Voyage } {
  const state = createGameWithEverythingUnlocked();
  const harbourOn = (island: ReturnType<typeof homeIsland>) => constructBuilding(state, gameData, 'harbour', findFreeTileOfTerrain(state, island, 'shore'));
  const home = harbourOn(homeIsland(state));
  home.storage = { ...enoughToBuild };
  const far = harbourOn(requireValue(state.islands[islandId], islandId));
  far.storage = { ...farStores };
  const simulation = new Simulation(state);
  simulation.submit({ kind: 'createSeaRoute', originHarbourId: home.id, destinationHarbourId: far.id });
  const { route } = requireValue(voyageTo(simulation.state, islandId), 'the voyage');
  simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: route.id, direction: 'outbound', resources: [...everything] });
  return { state: simulation.state, voyage: requireValue(voyageTo(simulation.state, islandId), 'the voyage') };
}

function askingForWood(voyage: Voyage): Advice {
  return step('loadShipOutbound', 'More wood, please.', { kind: 'loadShip', seaRouteId: voyage.route.id, direction: voyage.outward, resources: [...everything] });
}

describe.each(['iron', 'coal', 'clay'] as const)('the ship to the %s island', (role) => {
  const islandId = islandIdFor(role);

  it('keeps its wood and stone while the island is asking for them', () => {
    const { state, voyage } = settling(islandId, enoughToBuild);
    const asking = askingForWood(voyage);
    expect(adviceOnceSupplied(state, gameData, voyage, islandId, asking)).toBe(asking);
  });

  it('keeps them while the island waits for the ship to bring what it cannot pay for', () => {
    const { state, voyage } = settling(islandId, { food: 20 });
    const waitingForTheShip = waiting('shipBringsSupplies', 'Any tide now.');
    expect(adviceOnceSupplied(state, gameData, voyage, islandId, waitingForTheShip)).toBe(waitingForTheShip);
  });

  it('carries only grain once the island has what it needs', () => {
    const { state, voyage } = settling(islandId, enoughToBuild);
    expect(adviceOnceSupplied(state, gameData, voyage, islandId, null)).toMatchObject({ id: 'shipOnlyFood', action: { resources: ['food'] } });
  });
});

describe('Foothold', () => {
  it('has the ship carry only grain once cottage and mine can be paid for, and never asks for the wood back', () => {
    const { state } = settling(islandIdFor('iron'), enoughToBuild);
    const simulation = new Simulation(state);
    const advice = adviseOnFoothold(simulation.state, gameData, { achieved: 0, required: 1 });
    expect(advice).toMatchObject({ id: 'shipOnlyFood', action: { kind: 'loadShip', resources: ['food'] } });
    if (advice.action?.kind === 'loadShip') {
      const { seaRouteId, direction, resources } = advice.action;
      simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId, direction, resources });
    }
    expect(adviseOnFoothold(simulation.state, gameData, { achieved: 0, required: 1 })).toMatchObject({ id: 'buildCottageOverseas' });
  });
});
