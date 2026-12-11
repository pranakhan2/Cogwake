// Pillar 4 of docs/RAILWAY_AND_ROADS.md: "No signals, no deadlocks. Trains
// look after themselves." Random railways with many trains are run for a long
// time, checking after every tick that no two trains touch, every train is on
// track, at most one train uses each branch, and every train keeps moving.
// Then the track is changed under running trains.

import { describe, expect, it } from 'vitest';
import { layTrack } from '../../src/simulation/railway/layTrack';
import { findRailwayProblems } from '../../src/simulation/railway/railwayIntegrity';
import type { Railway } from '../../src/simulation/railway/railwayState';
import { removeTrack } from '../../src/simulation/railway/trackRemoval';
import { buyTrain } from '../../src/simulation/railway/trainPurchase';
import { advanceRailway } from '../../src/simulation/railway/trainMovement';
import { addRandomTrains, randomRailway, tryRandomBranch, type RandomRailway } from './randomRailways';
import { runRailway, runRailwayChecked, secondsPerTick } from './railwayRunner';
import { at, flatGround, idIssuer, lay, path, rectangleLoop, settings } from './railwayTestGround';

/** Every train must cover some track in every stretch of this long. */
const progressWindowSeconds = 150;

function expectSafeAndMovingFor(railway: Railway, seconds: number): void {
  const ticksPerWindow = Math.round(progressWindowSeconds / secondsPerTick);
  let odometersAtWindowStart = new Map(Object.values(railway.trains).map((train) => [train.id, train.odometerTiles]));
  const ticks = Math.round(seconds / secondsPerTick);
  for (let tick = 1; tick <= ticks; tick += 1) {
    advanceRailway(railway, settings, secondsPerTick);
    const problems = findRailwayProblems(railway, settings);
    if (problems.length > 0) {
      throw new Error(`tick ${tick}: ${JSON.stringify(problems)}`);
    }
    if (tick % ticksPerWindow === 0) {
      const stuck = Object.values(railway.trains).filter((train) => train.odometerTiles - (odometersAtWindowStart.get(train.id) ?? 0) < 1);
      if (stuck.length > 0) {
        throw new Error(`tick ${tick}: trains stopped moving: ${JSON.stringify(stuck.map((train) => ({ id: train.id, hold: train.holdReason, trail: train.trail, trip: train.branchTrip })))}`);
      }
      odometersAtWindowStart = new Map(Object.values(railway.trains).map((train) => [train.id, train.odometerTiles]));
    }
  }
}

const loopSeeds = [11, 23, 37, 41, 59, 61, 73, 89];
const openLineSeeds = [12, 24, 38, 42, 58, 62, 74, 88];

describe('trains never overlap, never deadlock and always keep moving', () => {
  it.each(loopSeeds)('on a random loop with branches and many trains (seed %i)', (seed) => {
    const built = randomRailway(seed, 'loop');
    expect(Object.keys(built.railway.trains).length).toBeGreaterThanOrEqual(2);
    expectSafeAndMovingFor(built.railway, 900);
  });

  it.each(openLineSeeds)('on a random open line, as a convoy, with branches (seed %i)', (seed) => {
    const built = randomRailway(seed, 'openLine');
    expect(Object.keys(built.railway.trains).length).toBeGreaterThanOrEqual(1);
    expectSafeAndMovingFor(built.railway, 900);
  });

  it('branch trips really happen on the random loops while trains keep their distance', () => {
    const built = randomRailway(loopSeeds[0] ?? 11, 'loop');
    let branchTrips = 0;
    runRailway(built.railway, 600, () => {
      branchTrips = Math.max(branchTrips, Object.values(built.railway.trains).filter((train) => train.branchTrip !== null).length);
    });
    expect(branchTrips).toBeGreaterThanOrEqual(1);
  });
});

describe('changing the track under running trains leaves every train in a valid place', () => {
  function runningConvoy(): { railways: Record<string, Railway>; railway: Railway; ground: ReturnType<typeof flatGround> } {
    const ground = flatGround(30, 24);
    const railways: Record<string, Railway> = {};
    const issueId = idIssuer();
    const railway = lay(ground, railways, path([3, 3], [24, 3], [24, 18], [3, 18]), issueId);
    for (const near of [at(10, 3), at(24, 10), at(15, 18)]) {
      buyTrain(railway, ['goodsWagon', 'passengerCarriage'], settings, issueId, near);
    }
    runRailwayChecked(railway, 7);
    return { railways, railway, ground };
  }

  it('extending the open line', () => {
    const { railways, railway, ground } = runningConvoy();
    lay(ground, railways, path([3, 18], [3, 21], [10, 21]));
    expect(findRailwayProblems(railway, settings)).toEqual([]);
    expectSafeAndMovingFor(railway, 300);
  });

  it('closing the loop: the convoy carries on round it the same way', () => {
    const { railways, railway, ground } = runningConvoy();
    const direction = railway.mainLineDirection;
    lay(ground, railways, path([3, 18], [3, 3]));
    expect(railway.mainLine.isLoop).toBe(true);
    expect(railway.mainLineDirection).toBe(direction);
    expect(findRailwayProblems(railway, settings)).toEqual([]);
    expectSafeAndMovingFor(railway, 300);
  });

  it('adding a branch, then removing it while a train is up it', () => {
    const { railways, railway, ground } = runningConvoy();
    lay(ground, railways, path([3, 18], [3, 3]));
    lay(ground, railways, path([14, 18], [14, 10]));
    const issueId = idIssuer();
    const stationResult = railway.stations;
    expect(Object.keys(stationResult)).toHaveLength(0);
    railway.stations['railwayStation-at-branch-end'] = { id: 'railwayStation-at-branch-end', tile: at(14, 10) };
    let someoneOnBranch = false;
    runRailway(railway, 200, () => {
      someoneOnBranch ||= Object.values(railway.trains).some((train) => train.branchTrip !== null && train.trail.tiles[0]?.row === 12);
      if (someoneOnBranch && Object.keys(railway.branches).length > 0 && Object.values(railway.trains).some((train) => train.trail.tiles.some((tile) => tile.column === 14 && tile.row < 17))) {
        delete railway.stations['railwayStation-at-branch-end'];
        const removal = removeTrack(railway, path([14, 17], [14, 10]), settings);
        expect(removal.removed).toBe(true);
        expect(findRailwayProblems(railway, settings)).toEqual([]);
      }
    });
    expect(someoneOnBranch).toBe(true);
    expect(Object.keys(railway.branches)).toHaveLength(0);
    expect(issueId('train')).toBeTruthy();
    expectSafeAndMovingFor(railway, 300);
  });

  it('removing a stretch a train is on, opening the loop', () => {
    const { railways, railway, ground } = runningConvoy();
    lay(ground, railways, path([3, 18], [3, 3]));
    runRailwayChecked(railway, 3);
    const someTrain = Object.values(railway.trains)[0];
    const underTrain = someTrain?.trail.tiles.slice(0, 2) ?? [];
    const removal = removeTrack(railway, underTrain, settings);
    expect(removal).toMatchObject({ removed: true });
    expect(removal.removed && removal.trains.liftedTrainIds).toContain(someTrain?.id);
    expect(railway.mainLine.isLoop).toBe(false);
    expect(findRailwayProblems(railway, settings)).toEqual([]);
    expectSafeAndMovingFor(railway, 300);
  });

  it.each([5, 17, 29, 43])('random edits during a long run on a random railway (seed %i)', (seed) => {
    const built: RandomRailway = randomRailway(seed, seed % 2 === 0 ? 'openLine' : 'loop');
    for (let edit = 0; edit < 12; edit += 1) {
      runRailwayChecked(built.railway, 20 + built.random.nextIntegerBelow(40));
      randomEdit(built);
      expect(findRailwayProblems(built.railway, settings)).toEqual([]);
    }
    expectSafeAndMovingFor(built.railway, 300);
  });
});

/** One random change: extend or shorten an end, open or close the loop, add or remove a branch, or buy a train. */
function randomEdit(built: RandomRailway): void {
  const { railway, random } = built;
  const choice = random.nextIntegerBelow(5);
  const mainTiles = railway.mainLine.tiles;
  const first = mainTiles[0]?.tile;
  const last = mainTiles[mainTiles.length - 1]?.tile;
  if (choice === 0 && !railway.mainLine.isLoop && last !== undefined) {
    const step = random.pickFrom([at(1, 0), at(-1, 0), at(0, 1), at(0, -1)]);
    const length = 1 + random.nextIntegerBelow(4);
    layTrack(built.ground, built.railways, path([last.column, last.row], [last.column + step.column * length, last.row + step.row * length]), settings, built.issueId);
  } else if (choice === 1 && first !== undefined && last !== undefined) {
    const stretch = railway.mainLine.isLoop ? mainTiles.slice(2, 4).map((tile) => tile.tile) : mainTiles.slice(-2).map((tile) => tile.tile);
    const stationsThere = Object.values(railway.stations).filter((station) => stretch.some((tile) => tile.column === station.tile.column && tile.row === station.tile.row));
    stationsThere.forEach((station) => delete railway.stations[station.id]);
    removeTrack(railway, stretch, settings);
  } else if (choice === 2) {
    tryRandomBranch(built);
  } else if (choice === 3) {
    const branch = Object.values(railway.branches)[0];
    if (branch !== undefined) {
      Object.values(railway.stations)
        .filter((station) => branch.tiles.some((tile) => tile.tile.column === station.tile.column && tile.tile.row === station.tile.row))
        .forEach((station) => delete railway.stations[station.id]);
      removeTrack(railway, branch.tiles.map((tile) => tile.tile), settings);
    }
  } else {
    addRandomTrains(built, 1);
  }
}
