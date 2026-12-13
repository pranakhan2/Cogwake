// What a train will pick up at its next call, read from the plan the
// railway's own dispatcher gave it.

import { describe, expect, it } from 'vitest';
import { nextCallOf } from '../../src/debug/tabs/logistics/plannedLoading';
import { addStation, addTrain, layFinishedLoop, loopAlong, removeAllTrains } from '../helpers/railwayWorld';
import { createSmallWorld } from '../helpers/smallWorld';

function railwayWithTwoStations() {
  const state = createSmallWorld();
  const railway = layFinishedLoop(state, loopAlong({ column: 3, row: 2 }, { column: 30, row: 2 }, 3));
  removeAllTrains(railway);
  const first = addStation(state, { column: 20, row: 2 });
  const second = addStation(state, { column: 27, row: 2 });
  const train = addTrain(state, railway, ['goodsWagon'], { column: 10, row: 2 });
  return { railway, first, second, train };
}

describe('nextCallOf', () => {
  it('names the next station of the plan and what the train will pick up there', () => {
    const { railway, first, second, train } = railwayWithTwoStations();
    train.plan = [
      { stationId: first.id, pickUps: [{ kind: 'goods', resource: 'stone', amount: 5, toStationId: second.id, lotKey: 'stone>any' }], setDowns: [] },
      { stationId: second.id, pickUps: [], setDowns: [{ kind: 'goods', resource: 'stone', amount: 5, toStationId: second.id, lotKey: 'stone>any' }] },
    ];
    expect(nextCallOf(railway, train)).toEqual({
      stationId: first.id,
      isStandingThere: false,
      loads: [{ resource: 'stone', amount: 5, destinationStationId: second.id }],
    });
  });

  it('counts passengers as passengers', () => {
    const { railway, first, second, train } = railwayWithTwoStations();
    train.plan = [{ stationId: first.id, pickUps: [{ kind: 'passengers', resource: null, amount: 2, toStationId: second.id, lotKey: 'passengers' }], setDowns: [] }];
    expect(nextCallOf(railway, train)?.loads).toEqual([{ resource: 'passengers', amount: 2, destinationStationId: second.id }]);
  });

  it('says a train with nothing planned has no next call', () => {
    const { railway, train } = railwayWithTwoStations();
    train.plan = [];
    expect(nextCallOf(railway, train)).toBeNull();
  });
});
