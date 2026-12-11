import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { deliverWithinCatchments } from '../../src/simulation/economy/localDeliverySystem';
import type { GameState } from '../../src/simulation/GameState';
import { layLine } from '../helpers/fakeTrain';
import { build, createSmallWorld } from '../helpers/smallWorld';

const catchmentRadiusTiles = gameData.buildings.depot.catchmentRadiusTiles ?? 0;

function deliver(state: GameState): void {
  deliverWithinCatchments(state, gameData);
}

describe('localDeliverySystem', () => {
  it('depots serve a catchment: producer output inside it is collected into the depot', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const lumberCamp = build(state, 'lumberCamp', 5 + catchmentRadiusTiles, 5 + catchmentRadiusTiles, { wood: 2 });
    deliver(state);
    expect(depot.storage).toEqual({ wood: 2 });
    expect(lumberCamp.storage).toEqual({});
  });

  it('goods collected into a storehouse count as delivered to storehouses', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5, { wood: 60 });
    build(state, 'lumberCamp', 7, 5, { wood: 2 });
    deliver(state);
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({ wood: 2 });
  });

  it('harbours serve a catchment like depots do', () => {
    const state = createSmallWorld();
    const harbour = build(state, 'harbour', 5, 5);
    build(state, 'farm', 6, 6, { food: 3 });
    deliver(state);
    expect(harbour.storage).toEqual({ food: 3 });
  });

  it('producer output outside every catchment stays at the producer', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const lumberCamp = build(state, 'lumberCamp', 5 + catchmentRadiusTiles + 1, 5, { wood: 2 });
    deliver(state);
    expect(depot.storage).toEqual({});
    expect(lumberCamp.storage).toEqual({ wood: 2 });
  });

  it('a catchment does not reach across the sea to another island', () => {
    const state = createSmallWorld({ oceanColumn: 7 });
    const depot = build(state, 'depot', 6, 5);
    const ironMine = build(state, 'ironMine', 8, 5, { ironOre: 2 });
    deliver(state);
    expect(depot.storage).toEqual({});
    expect(ironMine.storage).toEqual({ ironOre: 2 });
  });

  it('output that does not fit in the storehouse waits at the producer', () => {
    const state = createSmallWorld();
    const capacity = gameData.buildings.depot.storageCapacityPerResource;
    const depot = build(state, 'depot', 5, 5, { wood: capacity - 1 });
    const lumberCamp = build(state, 'lumberCamp', 6, 5, { wood: 2 });
    deliver(state);
    expect(depot.storage).toEqual({ wood: capacity });
    expect(lumberCamp.storage).toEqual({ wood: 1 });
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({ wood: 1 });
  });

  it('producer output waits at a serving station that a train calls at', () => {
    const state = createSmallWorld();
    const station = build(state, 'station', 10, 5);
    const otherStation = build(state, 'station', 30, 5);
    layLine(state, [station, otherStation]);
    const quarry = build(state, 'quarry', 12, 5, { stone: 2 });
    deliver(state);
    expect(station.storage).toEqual({ stone: 2 });
    expect(quarry.storage).toEqual({});
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({});
  });

  it('a station that no train calls at collects nothing', () => {
    const state = createSmallWorld();
    const station = build(state, 'station', 10, 5);
    const quarry = build(state, 'quarry', 12, 5, { stone: 2 });
    deliver(state);
    expect(station.storage).toEqual({});
    expect(quarry.storage).toEqual({ stone: 2 });
  });

  it('output goes to a serving storehouse before a serving station', () => {
    const state = createSmallWorld();
    const station = build(state, 'station', 10, 5);
    layLine(state, [station, build(state, 'station', 30, 5)]);
    const depot = build(state, 'depot', 14, 5);
    build(state, 'quarry', 11, 5, { stone: 2 });
    deliver(state);
    expect(depot.storage).toEqual({ stone: 2 });
    expect(station.storage).toEqual({});
  });

  it('consumer inputs are supplied from storehouses in whose catchment the consumer lies', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5, { ironOre: 30, wood: 30, stone: 30 });
    const smelter = build(state, 'smelter', 7, 5);
    deliver(state);
    const smelterCapacity = gameData.buildings.smelter.storageCapacityPerResource;
    expect(smelter.storage).toEqual({ ironOre: smelterCapacity, wood: smelterCapacity });
    expect(depot.storage).toEqual({ ironOre: 30 - smelterCapacity, wood: 30 - smelterCapacity, stone: 30 });
  });

  it('consumer inputs left on a station platform by a train are supplied to the consumer', () => {
    const state = createSmallWorld();
    const station = build(state, 'station', 10, 5, { ironOre: 4, food: 3 });
    const smelter = build(state, 'smelter', 12, 5);
    deliver(state);
    expect(smelter.storage).toEqual({ ironOre: 4 });
    expect(station.storage).toEqual({ food: 3 });
  });

  it('the smelter\'s iron is collected and its inputs are not taken away', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    const smelter = build(state, 'smelter', 7, 5, { iron: 1, ironOre: 1, wood: 1 });
    deliver(state);
    expect(depot.storage).toEqual({ iron: 1 });
    expect(smelter.storage).toEqual({ ironOre: 1, wood: 1 });
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({ iron: 1 });
  });
});
