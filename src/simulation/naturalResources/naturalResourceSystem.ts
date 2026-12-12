// Natural resources system: runs right after production. For each finished
// producer that harvests the land it
//
// 1. takes from its working area what the batches it finished this tick
//    yielded (a unit of the good is a unit taken from the land);
// 2. lets the land grow back (see regrowth);
// 3. measures the stock left in each working area, how fast it is changing,
//    and sets the pace the land allows: full speed with plenty in reach,
//    slowing in proportion below `slowsBelowShareOfFull`, and stopped with
//    less than one batch left in reach. Production reads the pace next tick.
//
// Producers that are gone are forgotten.

import type { GameData, NaturalResourceDefinition } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { groundHarvestedBy } from './groundRules';
import { harvestFrom } from './harvesting';
import type { ProducerHarvest } from './naturalResourceState';
import { regrowTheLand } from './regrowth';
import { stockOf, workedTilesOf } from './workingArea';

const secondsPerMinute = 60;

export function advanceNaturalResources(state: GameState, data: GameData): void {
  const harvesters = harvestingProducers(state, data);
  for (const { producer, ground } of harvesters) {
    takeTodaysHarvest(state, data, producer, ground);
  }
  regrowTheLand(state, data);
  for (const { producer, ground } of harvesters) {
    measureWorkingArea(state, data, producer, ground);
  }
  forgetProducersThatAreGone(state);
}

/** How fast the land lets a producer work, from 1 down to 0; 1 for one that harvests nothing or has not been measured yet. */
export function harvestPaceOf(state: GameState, producer: Building): number {
  return state.naturalResources.producers[producer.id]?.pace ?? 1;
}

/** Units of its good a producer's batch takes from the land. */
export function batchUnits(data: GameData, producer: Building, ground: NaturalResourceDefinition): number {
  return data.buildings[producer.kind].production?.outputs[ground.good] ?? 0;
}

function harvestingProducers(state: GameState, data: GameData): { producer: Building; ground: NaturalResourceDefinition }[] {
  const harvesters: { producer: Building; ground: NaturalResourceDefinition }[] = [];
  for (const producer of Object.values(state.buildings)) {
    const ground = groundHarvestedBy(data, producer.kind);
    if (ground !== null && producer.production !== null && isComplete(producer)) {
      harvesters.push({ producer, ground });
    }
  }
  return harvesters;
}

function takeTodaysHarvest(state: GameState, data: GameData, producer: Building, ground: NaturalResourceDefinition): void {
  const record = state.naturalResources.producers[producer.id];
  const batchesFinished = producer.production?.completedCycles ?? 0;
  if (record === undefined || batchesFinished <= record.batchesHarvested) {
    return;
  }
  const units = (batchesFinished - record.batchesHarvested) * batchUnits(data, producer, ground);
  harvestFrom(state, ground, workedTilesOf(state, ground, producer), units);
  record.batchesHarvested = batchesFinished;
}

function measureWorkingArea(state: GameState, data: GameData, producer: Building, ground: NaturalResourceDefinition): void {
  const { stock, fullStock } = stockOf(state, ground, workedTilesOf(state, ground, producer));
  const pace = paceAllowed(stock, fullStock, batchUnits(data, producer, ground), ground);
  const record = state.naturalResources.producers[producer.id];
  if (record === undefined) {
    state.naturalResources.producers[producer.id] = firstMeasurement(producer, stock, fullStock, pace);
    return;
  }
  const changePerMinute = ((stock - record.stockInReach) / secondsPerTick(data)) * secondsPerMinute;
  const blend = secondsPerTick(data) / data.naturalResources.stockTrendAveragingSeconds;
  record.stockChangePerMinute += (changePerMinute - record.stockChangePerMinute) * blend;
  record.stockInReach = stock;
  record.fullStockInReach = fullStock;
  record.pace = pace;
}

/** Full speed with plenty in reach, slower in proportion below the slowing share, stopped with less than a batch. */
function paceAllowed(stock: number, fullStock: number, unitsPerBatch: number, ground: NaturalResourceDefinition): number {
  if (fullStock <= 0 || stock < unitsPerBatch) {
    return 0;
  }
  return Math.min(1, stock / fullStock / ground.slowsBelowShareOfFull);
}

function firstMeasurement(producer: Building, stock: number, fullStock: number, pace: number): ProducerHarvest {
  return {
    batchesHarvested: producer.production?.completedCycles ?? 0,
    pace,
    stockInReach: stock,
    fullStockInReach: fullStock,
    stockChangePerMinute: 0,
  };
}

function forgetProducersThatAreGone(state: GameState): void {
  for (const buildingId of Object.keys(state.naturalResources.producers)) {
    if (state.buildings[buildingId] === undefined) {
      delete state.naturalResources.producers[buildingId];
    }
  }
}
