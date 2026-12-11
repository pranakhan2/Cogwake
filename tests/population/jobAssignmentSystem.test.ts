import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Worker } from '../../src/simulation/GameState';
import { assignJobs } from '../../src/simulation/population/jobAssignmentSystem';
import { JourneyPlanner } from '../../src/simulation/population/journeyPlanner';
import { layLine } from '../helpers/fakeTrain';
import { build, createSmallWorld, residentsOf } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const walkingRangeTiles = gameData.workers.walkingRangeTiles;

function workplacesOf(workers: readonly Worker[]): Array<string | null> {
  return workers.map((worker) => worker.workplaceId);
}

describe('jobAssignmentSystem', () => {
  it('unemployed workers are assigned to the nearest reachable workplace with a vacancy', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const fartherCamp = build(state, 'lumberCamp', 11, 5);
    const nearerCamp = build(state, 'lumberCamp', 7, 5);
    assignJobs(state, gameData);
    const residents = residentsOf(state, cottage);
    expect(workplacesOf(residents)).toEqual([nearerCamp.id, nearerCamp.id, fartherCamp.id, fartherCamp.id]);
    expect(nearerCamp.assignedWorkerIds).toEqual([residents[0]?.id, residents[1]?.id]);
  });

  it('a workplace takes no more workers than it has posts', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const lumberCamp = build(state, 'lumberCamp', 7, 5);
    assignJobs(state, gameData);
    assignJobs(state, gameData);
    expect(lumberCamp.assignedWorkerIds).toHaveLength(gameData.buildings.lumberCamp.workerPosts);
    expect(residentsOf(state, cottage).filter((worker) => worker.workplaceId === null)).toHaveLength(2);
  });

  it('workers walk to a workplace within walking range', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const lumberCamp = build(state, 'lumberCamp', 5 + walkingRangeTiles, 5);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBe(lumberCamp.id);
    const trip = new JourneyPlanner(state, gameData).plan(cottage.islandId, cottage.tile, 'toWork', lumberCamp);
    expect(trip?.journey.legs.map((leg) => leg.kind)).toEqual(['walk']);
  });

  it('a workplace beyond walking range with no train route cannot be taken', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    build(state, 'lumberCamp', 5 + walkingRangeTiles + 1, 5);
    assignJobs(state, gameData);
    expect(workplacesOf(residentsOf(state, cottage))).toEqual([null, null, null, null]);
  });

  it('a station on no line does not make a far workplace reachable', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    build(state, 'station', 7, 5);
    build(state, 'station', 25, 5);
    build(state, 'lumberCamp', 27, 5);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBeNull();
  });

  it('beyond walking range, workers walk to a station, ride the train and walk from the destination station', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const boardingStation = build(state, 'station', 7, 5);
    const alightingStation = build(state, 'station', 25, 5);
    const line = layLine(state, [boardingStation, alightingStation]);
    const lumberCamp = build(state, 'lumberCamp', 27, 5);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBe(lumberCamp.id);

    const trip = new JourneyPlanner(state, gameData).plan(cottage.islandId, cottage.tile, 'toWork', lumberCamp);
    const journey = requireValue(trip, 'trip').journey;
    expect(journey.legs).toEqual([
      { kind: 'walk', path: [{ column: 5, row: 5 }, { column: 6, row: 5 }, { column: 7, row: 5 }] },
      { kind: 'ride', trainLineId: line.id, boardingStationId: boardingStation.id, alightingStationId: alightingStation.id },
      { kind: 'walk', path: [{ column: 25, row: 5 }, { column: 26, row: 5 }, { column: 27, row: 5 }] },
    ]);
  });

  it('a nearby workplace on foot is preferred to a slower one by train', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    layLine(state, [build(state, 'station', 7, 5), build(state, 'station', 35, 5)]);
    build(state, 'lumberCamp', 36, 5);
    const nearCamp = build(state, 'lumberCamp', 5, 7);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBe(nearCamp.id);
  });

  it('workers stay on their home island', () => {
    const state = createSmallWorld({ oceanColumn: 7 });
    const cottage = build(state, 'cottage', 6, 5);
    build(state, 'ironMine', 8, 5);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBeNull();
  });

  it('a new train line lets waiting unemployed workers take a far job at once', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const boardingStation = build(state, 'station', 7, 5);
    const alightingStation = build(state, 'station', 25, 5);
    const lumberCamp = build(state, 'lumberCamp', 27, 5);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBeNull();
    layLine(state, [boardingStation, alightingStation]);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBe(lumberCamp.id);
  });
});
