// The free first train (GAME_DESIGN.md section 8, "Trains"): on every island,
// finishing the first loop of track brings a train from the company, free,
// once. A player with no stone at all who closes a loop has a working train.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { grantFirstTrains, removeTrain, Simulation, type Railway } from '../../src/simulation';
import { addStation, addTrain, layFinishedTrack, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId, ironIslandId } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';
import { rectangleLoop } from './railwayTestGround';

const trainsOn = (railway: Railway) => Object.values(railway.trains);

describe('the free first train', () => {
  it('comes when the loop closes, to a player with no stone, and runs', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 15, 15, { wood: 0, stone: 0, food: 50 });
    const railway = layFinishedTrack(state, straightRun({ column: 2, row: 2 }, { column: 12, row: 2 }));
    addStation(state, { column: 5, row: 2 });
    grantFirstTrains(state, gameData);
    expect(trainsOn(railway)).toEqual([]);
    layFinishedTrack(state, [...straightRun({ column: 12, row: 2 }, { column: 12, row: 8 }), ...straightRun({ column: 11, row: 8 }, { column: 2, row: 8 }), ...straightRun({ column: 2, row: 7 }, { column: 2, row: 2 })]);
    expect(railway.mainLine.isLoop).toBe(true);
    const simulation = new Simulation(state);
    for (let second = 0; second < 10; second += 1) {
      simulation.advance(1);
    }
    const [train] = trainsOn(railway);
    expect(trainsOn(railway)).toHaveLength(1);
    expect(train?.wagons).toEqual(gameData.railway.trains.freeFirstTrainWagons);
    expect(train?.odometerTiles ?? 0).toBeGreaterThan(0);
    expect(railway.firstTrainGrant?.freeTrainId).toBe(train?.id);
    expect(depot.storage.stone ?? 0).toBe(0);
    expect(depot.storage.wood ?? 0).toBe(0);
  });

  it('comes once per island: a train taken off is not sent again', () => {
    const state = createSmallWorld();
    const railway = layFinishedTrack(state, rectangleLoop(2, 2, 12, 8));
    grantFirstTrains(state, gameData);
    const [train] = trainsOn(railway);
    removeTrain(railway, requireValue(train, 'free train').id, gameData.railway);
    grantFirstTrains(state, gameData);
    expect(trainsOn(railway)).toEqual([]);
  });

  it('is not sent to an island already running a train of its own, which counts as granted', () => {
    const state = createSmallWorld();
    const railway = layFinishedTrack(state, rectangleLoop(2, 2, 12, 8));
    addTrain(state, railway, ['goodsWagon']);
    grantFirstTrains(state, gameData);
    expect(trainsOn(railway)).toHaveLength(1);
    expect(railway.firstTrainGrant).toEqual({ freeTrainId: null, grantedAtTick: state.tick });
  });

  it('is sent on every island, the iron island too, and on the first tick to a finished loop from an older save', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    const home = layFinishedTrack(state, rectangleLoop(2, 2, 12, 8));
    const iron = layFinishedTrack(state, rectangleLoop(24, 2, 34, 8));
    expect(home.firstTrainGrant).toBeUndefined();
    grantFirstTrains(state, gameData);
    expect(trainsOn(requireValue(state.railways[homeIslandId], 'home railway'))).toHaveLength(1);
    expect(trainsOn(requireValue(state.railways[ironIslandId], 'iron railway'))).toHaveLength(1);
    expect(iron.firstTrainGrant?.freeTrainId).not.toBeNull();
  });
});
