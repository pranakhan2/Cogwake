import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { advanceProduction } from '../../src/simulation/economy/productionSystem';
import type { Building, GameState, Worker } from '../../src/simulation/GameState';
import { build, createSmallWorld, employ, putAtWork, residentsOf, runTicks, ticksIn } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

interface ProducerSetup {
  readonly state: GameState;
  readonly producer: Building;
  readonly cottage: Building;
  readonly residents: Worker[];
}

function producerWithResidents(kind: 'lumberCamp' | 'smelter' = 'lumberCamp'): ProducerSetup {
  const state = createSmallWorld();
  const cottage = build(state, 'cottage', 3, 5);
  const producer = build(state, kind, 6, 5);
  return { state, producer, cottage, residents: residentsOf(state, cottage) };
}

function feed(cottage: Building, isFed: boolean): void {
  requireValue(cottage.housing, 'housing').residentsAreFed = isFed;
}

function produceFor(state: GameState, seconds: number): void {
  runTicks(state, ticksIn(seconds), [advanceProduction]);
}

function production(building: Building) {
  return requireValue(building.production, 'production state');
}

const lumberCycleSeconds = gameData.buildings.lumberCamp.production?.cycleSeconds ?? 0;
const smelterCycleSeconds = gameData.buildings.smelter.production?.cycleSeconds ?? 0;

describe('productionSystem', () => {
  it('a building produces only while workers are on site', () => {
    const { state, producer, cottage, residents } = producerWithResidents();
    feed(cottage, true);
    const [worker] = residents;
    employ(requireValue(worker, 'worker'), producer);
    produceFor(state, lumberCycleSeconds * 2);
    expect(production(producer).progressSeconds).toBe(0);
    expect(production(producer).stall).toBe('noWorkersOnSite');
    expect(producer.storage).toEqual({});

    requireValue(worker, 'worker').activity = { kind: 'atWork', shiftSecondsRemaining: 60 };
    produceFor(state, 1);
    expect(production(producer).progressSeconds).toBeGreaterThan(0);
    expect(production(producer).stall).toBeNull();
  });

  it('production rate is proportional to how many worker posts are filled', () => {
    const half = producerWithResidents();
    feed(half.cottage, true);
    putAtWork(requireValue(half.residents[0], 'worker'), half.producer);
    produceFor(half.state, lumberCycleSeconds);
    expect(production(half.producer).progressSeconds).toBeCloseTo(lumberCycleSeconds / 2);
    expect(half.producer.storage).toEqual({});

    const full = producerWithResidents();
    feed(full.cottage, true);
    putAtWork(requireValue(full.residents[0], 'worker'), full.producer);
    putAtWork(requireValue(full.residents[1], 'worker'), full.producer);
    produceFor(full.state, lumberCycleSeconds);
    expect(full.producer.storage).toEqual(gameData.buildings.lumberCamp.production?.outputs);
    expect(production(full.producer).completedCycles).toBe(1);
  });

  it('hungry workers work at half speed', () => {
    const { state, producer, cottage, residents } = producerWithResidents();
    feed(cottage, false);
    putAtWork(requireValue(residents[0], 'worker'), producer);
    putAtWork(requireValue(residents[1], 'worker'), producer);
    produceFor(state, lumberCycleSeconds);
    expect(production(producer).progressSeconds).toBeCloseTo(lumberCycleSeconds * gameData.workers.hungryWorkSpeedFactor);
    produceFor(state, lumberCycleSeconds);
    expect(production(producer).completedCycles).toBe(1);
  });

  it('the smelter converts iron ore and wood into iron, taking the inputs when a cycle starts', () => {
    const { state, producer, cottage, residents } = producerWithResidents('smelter');
    feed(cottage, true);
    putAtWork(requireValue(residents[0], 'worker'), producer);
    putAtWork(requireValue(residents[1], 'worker'), producer);
    producer.storage = { ironOre: 5, wood: 3 };
    produceFor(state, 0.1);
    expect(producer.storage).toEqual({ ironOre: 3, wood: 2 });
    expect(production(producer).inputsTakenForCurrentCycle).toBe(true);
    produceFor(state, smelterCycleSeconds - 0.1);
    expect(producer.storage).toEqual({ ironOre: 3, wood: 2, iron: 1 });
    expect(production(producer).completedCycles).toBe(1);
  });

  it('a producer without its inputs stalls with missingInputs', () => {
    const { state, producer, cottage, residents } = producerWithResidents('smelter');
    feed(cottage, true);
    putAtWork(requireValue(residents[0], 'worker'), producer);
    producer.storage = { ironOre: 2 };
    produceFor(state, 5);
    expect(production(producer).stall).toBe('missingInputs');
    expect(production(producer).progressSeconds).toBe(0);
    expect(producer.storage).toEqual({ ironOre: 2 });
  });

  it('a producer whose output storage is full stalls with outputStorageFull', () => {
    const { state, producer, cottage, residents } = producerWithResidents();
    feed(cottage, true);
    putAtWork(requireValue(residents[0], 'worker'), producer);
    const capacity = gameData.buildings.lumberCamp.storageCapacityPerResource;
    producer.storage = { wood: capacity - 1 };
    produceFor(state, 5);
    expect(production(producer).stall).toBe('outputStorageFull');
    expect(production(producer).progressSeconds).toBe(0);
    expect(producer.storage).toEqual({ wood: capacity - 1 });
  });

  it('counts only workers who are at work at this very workplace', () => {
    const { state, producer, cottage, residents } = producerWithResidents();
    feed(cottage, true);
    const worker = requireValue(residents[0], 'worker');
    employ(worker, producer);
    const journey = { purpose: 'toWork', destinationBuildingId: producer.id, legs: [], currentLegIndex: 0 } as const;
    worker.activity = { kind: 'walking', journey: { ...journey }, distanceAlongLegTiles: 0 };
    produceFor(state, 5);
    expect(production(producer).stall).toBe('noWorkersOnSite');
  });
});
