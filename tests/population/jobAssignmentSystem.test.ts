import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { GameState, Worker } from '../../src/simulation/GameState';
import { assignJobs } from '../../src/simulation/population/jobAssignmentSystem';
import { JourneyPlanner } from '../../src/simulation/population/journeyPlanner';
import { addStation, addTrain, layFinishedLoop, loopAlong, removeAllTrains } from '../helpers/railwayWorld';
import { build, createSmallWorld, residentsOf } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

/** How far a worker walks off-road on flat ground within the walking range. */
const walkingRangeTiles = Math.floor(gameData.roads.walkingRangeSeconds * gameData.roads.walkingPace.offRoadTilesPerSecond);

/**
 * A loop with its north side along row 8, a station a few tiles from (5, 5)
 * and one at `farColumn`; a passenger train if asked (the free first train
 * is taken off, so it is the only one).
 */
function railwayWithStations(state: GameState, farColumn: number, withTrain: boolean) {
  const railway = layFinishedLoop(state, loopAlong({ column: 2, row: 8 }, { column: 38, row: 8 }, 3));
  removeAllTrains(railway);
  const boardingStation = addStation(state, { column: 6, row: 8 });
  const alightingStation = addStation(state, { column: farColumn, row: 8 });
  if (withTrain) {
    addTrain(state, railway, ['passengerCarriage']);
  }
  return { railway, boardingStation, alightingStation };
}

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

  it('stations with no train do not make a far workplace reachable', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    railwayWithStations(state, 26, false);
    build(state, 'lumberCamp', 27, 6);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBeNull();
  });

  it('beyond walking range, workers walk to a station, ride the train and walk from the destination station', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const { railway, boardingStation, alightingStation } = railwayWithStations(state, 26, true);
    const lumberCamp = build(state, 'lumberCamp', 27, 6);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBe(lumberCamp.id);

    const trip = new JourneyPlanner(state, gameData).plan(cottage.islandId, cottage.tile, 'toWork', lumberCamp);
    const journey = requireValue(trip, 'trip').journey;
    expect(journey.legs.map((leg) => leg.kind)).toEqual(['walk', 'ride', 'walk']);
    expect(journey.legs[1]).toEqual({ kind: 'ride', islandId: railway.islandId, boardingStationId: boardingStation.id, alightingStationId: alightingStation.id });
    const firstWalk = journey.legs[0];
    const lastWalk = journey.legs[2];
    expect(firstWalk?.kind === 'walk' && firstWalk.path.tiles[firstWalk.path.tiles.length - 1]).toEqual(boardingStation.tile);
    expect(lastWalk?.kind === 'walk' && lastWalk.path.tiles[lastWalk.path.tiles.length - 1]).toEqual(lumberCamp.tile);
  });

  it('a nearby workplace on foot is preferred to a slower one by train', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    railwayWithStations(state, 36, true);
    build(state, 'lumberCamp', 36, 6);
    const nearCamp = build(state, 'lumberCamp', 5, 3);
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

  it('a new train lets waiting unemployed workers take a far job at once', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const { railway } = railwayWithStations(state, 26, false);
    const lumberCamp = build(state, 'lumberCamp', 27, 6);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBeNull();
    addTrain(state, railway, ['passengerCarriage']);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage)[0]?.workplaceId).toBe(lumberCamp.id);
  });

  it('a jobless neighbour takes over the post of a train commuter who is at home, on the look-round tick', () => {
    const state = createSmallWorld();
    const farCottage = build(state, 'cottage', 5, 5);
    railwayWithStations(state, 26, true);
    const lumberCamp = build(state, 'lumberCamp', 27, 6);
    assignJobs(state, gameData);
    const commuters = residentsOf(state, farCottage).filter((worker) => worker.workplaceId === lumberCamp.id);
    expect(commuters).toHaveLength(2);
    const nearCottage = build(state, 'cottage', 27, 4);
    state.tick = 1;
    assignJobs(state, gameData);
    expect(lumberCamp.assignedWorkerIds).toEqual(commuters.map((worker) => worker.id));
    state.tick = 0;
    assignJobs(state, gameData);
    assignJobs(state, gameData);
    const neighbours = residentsOf(state, nearCottage).map((worker) => worker.id);
    expect(lumberCamp.assignedWorkerIds.every((workerId) => neighbours.includes(workerId))).toBe(true);
    expect(commuters.map((worker) => worker.workplaceId)).toEqual([null, null]);
  });
});
