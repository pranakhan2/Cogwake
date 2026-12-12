// What a train will load at its next call, worked out on a trial copy with
// the simulation's own cargo rules, leaving the live world untouched.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { nextCallOf } from '../../src/debug/tabs/logistics/plannedLoading';
import { addStation, addTrain, layFinishedTrack, straightRun } from '../helpers/railwayWorld';
import { createSmallWorld } from '../helpers/smallWorld';

/** The train starts west of both stations, heading east along the line, so it calls at `first` next. */
function trainHeadingForTheFirstStation() {
  const state = createSmallWorld();
  const railway = layFinishedTrack(state, straightRun({ column: 3, row: 2 }, { column: 30, row: 2 }));
  const first = addStation(state, { column: 20, row: 2 });
  const second = addStation(state, { column: 27, row: 2 });
  const train = addTrain(state, railway, ['goodsWagon'], { column: 10, row: 2 });
  return { state, railway, first, second, train };
}

describe('nextCallOf', () => {
  it('names the next station and what the train will load there, without touching the world', () => {
    const { state, railway, first, second, train } = trainHeadingForTheFirstStation();
    first.storage = { stone: 25 };
    train.overrides.stationCargoOrders[first.id] = { mustLoad: ['stone'], mustNotLoad: [], leaveAboard: [] };
    const call = nextCallOf(state, gameData, railway, train);
    expect(call).toEqual({
      stationId: first.id,
      isStandingThere: false,
      loads: [{ resource: 'stone', amount: gameData.railway.wagons.goodsWagon.cargoCapacityUnits, destinationStationId: second.id }],
    });
    expect(first.storage).toEqual({ stone: 25 });
    expect(train.cargo).toEqual([]);
  });

  it('unloads what is bound for the station before working out what it loads there', () => {
    const { state, railway, first, second, train } = trainHeadingForTheFirstStation();
    train.cargo = [{ resource: 'wood', amount: 4, destinationStationId: first.id }];
    train.overrides.stationCargoOrders[first.id] = { mustLoad: ['wood'], mustNotLoad: [], leaveAboard: [] };
    const call = nextCallOf(state, gameData, railway, train);
    expect(call?.loads).toEqual([{ resource: 'wood', amount: 4, destinationStationId: second.id }]);
    expect(first.storage).toEqual({});
    expect(train.cargo).toEqual([{ resource: 'wood', amount: 4, destinationStationId: first.id }]);
  });

  it('says a train that calls at no station has no next call', () => {
    const { state, railway, first, second, train } = trainHeadingForTheFirstStation();
    train.overrides.skippedStationIds.push(first.id, second.id);
    expect(nextCallOf(state, gameData, railway, train)).toBeNull();
  });
});
