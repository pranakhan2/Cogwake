// Sound hears what happened by comparing two snapshots of the world.

import { describe, expect, it } from 'vitest';
import { detectWorldEvents } from '../../src/audio/listening/detectWorldEvents';
import { emptySnapshot, withBuilding, withCart, withShip, withTrain, withWorkers, withWorks } from './snapshotFixtures';

const noCancellations = new Set<string>();

function kindsBetween(previous: ReturnType<typeof emptySnapshot>, next: ReturnType<typeof emptySnapshot>, cancelled = noCancellations): string[] {
  return detectWorldEvents(previous, next, cancelled).map((event) => event.kind);
}

describe('world events from snapshots', () => {
  it('hears nothing when nothing changed', () => {
    const snapshot = withTrain(withCart(emptySnapshot(1), 'cart-1', {}), { id: 'train-1' });
    expect(kindsBetween(snapshot, { ...snapshot, tick: 2 })).toEqual([]);
  });

  it('hears a train leave, reach and load at a station', () => {
    const atStation = withTrain(emptySnapshot(1), { id: 'train-1', stationId: 'station-1', loadUnits: 4 });
    const loading = withTrain(emptySnapshot(2), { id: 'train-1', stationId: 'station-1', loadUnits: 9 });
    const running = withTrain(emptySnapshot(3), { id: 'train-1', stationId: null, loadUnits: 9 });
    expect(kindsBetween(atStation, loading)).toEqual(['trainLoaded']);
    expect(kindsBetween(loading, running)).toEqual(['trainDeparted']);
    expect(kindsBetween(running, atStation)).toEqual(['trainArrived']);
  });

  it('does not hear a new train arrive anywhere', () => {
    expect(kindsBetween(emptySnapshot(1), withTrain(emptySnapshot(2), { id: 'train-1', stationId: 'station-1' }))).toEqual([]);
  });

  it('hears a line of track wake, and not track coming up', () => {
    const dormant = emptySnapshot(1);
    const tiles = [{ column: 4, row: 4 }, { column: 5, row: 4 }];
    const live = { ...emptySnapshot(2), liveTrackTiles: tiles, liveTrackKeys: new Set(['4,4', '5,4']) };
    expect(detectWorldEvents(dormant, live, noCancellations)).toEqual([{ kind: 'trackWoke', position: { column: 4, row: 4 } }]);
    expect(kindsBetween(live, dormant)).toEqual([]);
  });

  it('hears a ship sail and dock', () => {
    const docked = withShip(emptySnapshot(1), 'route-1', { dockedAtHarbourId: 'harbour-1' });
    const sailing = withShip(emptySnapshot(2), 'route-1', { dockedAtHarbourId: null });
    expect(kindsBetween(docked, sailing)).toEqual(['shipDeparted']);
    expect(kindsBetween(sailing, docked)).toEqual(['shipArrived']);
  });

  it('hears an airship leave and come in, with a horn of its own', () => {
    const docked = withShip(emptySnapshot(1), 'route-1', { vessel: 'airship', dockedAtHarbourId: 'dock-1' });
    const flying = withShip(emptySnapshot(2), 'route-1', { vessel: 'airship', dockedAtHarbourId: null });
    expect(kindsBetween(docked, flying)).toEqual(['airshipDeparted']);
    expect(kindsBetween(flying, docked)).toEqual(['airshipArrived']);
  });

  it('hears a cart loaded and emptied', () => {
    const empty = withCart(emptySnapshot(1), 'cart-1', { isLoaded: false });
    const loaded = withCart(emptySnapshot(2), 'cart-1', { isLoaded: true });
    expect(kindsBetween(empty, loaded)).toEqual(['cartLoaded']);
    expect(kindsBetween(loaded, empty)).toEqual(['cartUnloaded']);
  });

  it('hears a building finished, at its tile', () => {
    const site = withBuilding(emptySnapshot(1), 'building-1', { constructionWorkSeconds: 19.9, position: { column: 7, row: 8 } });
    const finished = withBuilding(emptySnapshot(2), 'building-1', { constructionWorkSeconds: null, position: { column: 7, row: 8 } });
    expect(detectWorldEvents(site, finished, noCancellations)).toEqual([{ kind: 'buildingFinished', position: { column: 7, row: 8 } }]);
  });

  it('hears iron poured when a smelter completes a cycle, and no other producer', () => {
    const before = withBuilding(withBuilding(emptySnapshot(1), 'smelter-1', { kind: 'smelter', completedCycles: 2 }), 'quarry-1', { kind: 'quarry', completedCycles: 5 });
    const after = withBuilding(withBuilding(emptySnapshot(2), 'smelter-1', { kind: 'smelter', completedCycles: 3 }), 'quarry-1', { kind: 'quarry', completedCycles: 6 });
    expect(kindsBetween(before, after)).toEqual(['ironPoured']);
  });

  it('hears works finished, but not works the player cancelled', () => {
    const underWay = withWorks(withWorks(emptySnapshot(1), 'works-1', {}), 'works-2', {});
    expect(kindsBetween(underWay, emptySnapshot(2), new Set(['works-2']))).toEqual(['worksFinished']);
  });

  it('hears each settler arrive, with no place of its own', () => {
    const events = detectWorldEvents(withWorkers(emptySnapshot(1), 'worker-1'), withWorkers(emptySnapshot(2), 'worker-1', 'worker-2', 'worker-3'), noCancellations);
    expect(events).toEqual([
      { kind: 'settlerArrived', position: null },
      { kind: 'settlerArrived', position: null },
    ]);
  });
});
