import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { trainCarPlacements } from '../../src/simulation/transport/vehiclePlacement';
import { buildAt, connect, createHandBuiltWorld, runTrainsFor, runTrainsUntil } from './handBuiltWorld';

const straightLineMap = ['~~~~~~~~~~~~', '~..........~', '~..........~', '~~~~~~~~~~~~'];

function straightLineWorld() {
  const state = createHandBuiltWorld(straightLineMap);
  const west = buildAt(state, 'station', 1, 1);
  const east = buildAt(state, 'station', 9, 1);
  const line = connect(state, west, east);
  return { state, west, east, line };
}

const stopSeconds = gameData.vehicles.train.stopDurationSeconds;
const trainSpeed = gameData.vehicles.train.speedTilesPerSecond;

describe('train movement', () => {
  it('stands at a stop for the stop duration before departing', () => {
    const { state, line } = straightLineWorld();
    runTrainsFor(state, stopSeconds - 0.1);
    expect(line.train.stoppedAt).not.toBeNull();
    runTrainsFor(state, 0.1);
    expect(line.train.stoppedAt).toBeNull();
    expect(line.train.distanceAlongRouteTiles).toBe(0);
  });

  it('travels at the train speed', () => {
    const { state, line } = straightLineWorld();
    runTrainsFor(state, stopSeconds + 1);
    expect(line.train.distanceAlongRouteTiles).toBeCloseTo(trainSpeed * 1);
    expect(line.train.position.column).toBeCloseTo(1 + trainSpeed);
    expect(line.train.position.row).toBe(1);
  });

  it('stops exactly at the next stop and turns round at the end of the line', () => {
    const { state, east, line } = straightLineWorld();
    runTrainsUntil(state, () => line.train.stoppedAt?.stationId === east.id);
    expect(line.train.distanceAlongRouteTiles).toBe(8);
    expect(line.train.position).toEqual(east.tile);
    expect(line.train.travelDirection).toBe('towardsFirstStop');
  });

  it('shuttles back and forth between the end stops', () => {
    const { state, west, east, line } = straightLineWorld();
    const stationsCalledAt: string[] = [];
    let previousStop: string | null = line.train.stoppedAt?.stationId ?? null;
    for (let second = 0; second < 25; second += 0.1) {
      runTrainsFor(state, 0.1);
      const currentStop = line.train.stoppedAt?.stationId ?? null;
      if (currentStop !== null && currentStop !== previousStop) {
        stationsCalledAt.push(currentStop);
      }
      previousStop = currentStop;
    }
    expect(stationsCalledAt.slice(0, 4)).toEqual([east.id, west.id, east.id, west.id]);
  });

  it('calls at every stop along the way', () => {
    const { state, east, line } = straightLineWorld();
    const farEast = buildAt(state, 'station', 10, 2);
    connect(state, east, farEast);
    expect(line.stopStationIds).toHaveLength(3);
    runTrainsUntil(state, () => line.train.stoppedAt?.stationId === east.id);
    expect(line.train.travelDirection).toBe('towardsLastStop');
    runTrainsUntil(state, () => line.train.stoppedAt?.stationId === farEast.id);
    expect(line.train.travelDirection).toBe('towardsFirstStop');
  });
});

describe('train state', () => {
  it('carries on exactly the same after saving and loading', () => {
    const { state, line } = straightLineWorld();
    runTrainsFor(state, stopSeconds + 0.5);
    const loaded = loadGameFromJson(saveGameToJson(state));
    if (!loaded.loaded) {
      throw new Error('load failed');
    }
    runTrainsFor(state, 4);
    runTrainsFor(loaded.state, 4);
    expect(loaded.state.trainLines[line.id]).toEqual(line);
  });
});

describe('placing the train for drawing', () => {
  it('strings the wagons out behind the locomotive along the track, facing the way it travels', () => {
    const { state, line } = straightLineWorld();
    runTrainsFor(state, stopSeconds + 1);
    const [locomotive, firstWagon, secondWagon] = trainCarPlacements(state, line, 2, 0.75);
    expect(locomotive?.position).toEqual(line.train.position);
    expect(locomotive?.heading).toEqual({ column: 1, row: 0 });
    expect(firstWagon?.position.column).toBeCloseTo(line.train.position.column - 0.75);
    expect(secondWagon?.position.column).toBeCloseTo(line.train.position.column - 1.5);
    expect(secondWagon?.heading).toEqual({ column: 1, row: 0 });
  });

  it('closes the wagons up on the station tile at the end of the line', () => {
    const { state, line, west } = straightLineWorld();
    const placements = trainCarPlacements(state, line, 3, 0.75);
    expect(placements.map((placement) => placement.position)).toEqual([west.tile, west.tile, west.tile, west.tile]);
  });

  it('faces back along the line once it has turned round at the last stop', () => {
    const { state, east, line } = straightLineWorld();
    runTrainsUntil(state, () => line.train.stoppedAt?.stationId === east.id);
    expect(trainCarPlacements(state, line, 0, 0.75)[0]?.heading).toEqual({ column: -1, row: 0 });
  });
});
