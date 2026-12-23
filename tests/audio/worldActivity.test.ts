// Only things actually busy make their working sounds.

import { describe, expect, it } from 'vitest';
import { describeActivity } from '../../src/audio/listening/worldActivity';
import { emptySnapshot, withBuilding, withCart, withShip, withTrain, withWorks } from './snapshotFixtures';

const fullSpeedTilesPerTick = 0.26;

describe('what is busy', () => {
  it('a running train is busy, at a share of full speed, heavier when climbing', () => {
    const before = withTrain(emptySnapshot(10), { id: 'train-1', odometerTiles: 4 });
    const after = withTrain(emptySnapshot(12), { id: 'train-1', odometerTiles: 4.26, isClimbing: true });
    const [activity] = describeActivity(before, after, fullSpeedTilesPerTick);
    expect(activity?.kind).toBe('train');
    expect(activity?.intensity).toBeCloseTo(0.5);
    expect(activity?.heavy).toBe(true);
  });

  it('a train standing still is silent', () => {
    const train = withTrain(emptySnapshot(10), { id: 'train-1', odometerTiles: 4, stationId: 'station-1' });
    expect(describeActivity(train, { ...train, tick: 11 }, fullSpeedTilesPerTick)).toEqual([]);
  });

  it('a producer works only while its progress grows, including the tick its cycle completes', () => {
    const before = withBuilding(emptySnapshot(1), 'camp', { kind: 'lumberCamp', productionProgressSeconds: 3 });
    const working = withBuilding(emptySnapshot(2), 'camp', { kind: 'lumberCamp', productionProgressSeconds: 3.1 });
    const completed = withBuilding(emptySnapshot(3), 'camp', { kind: 'lumberCamp', productionProgressSeconds: 0, completedCycles: 1 });
    expect(describeActivity(before, working, fullSpeedTilesPerTick).map((activity) => activity.kind)).toEqual(['lumberCamp']);
    expect(describeActivity(working, completed, fullSpeedTilesPerTick).map((activity) => activity.kind)).toEqual(['lumberCamp']);
    expect(describeActivity(working, { ...working, tick: 3 }, fullSpeedTilesPerTick)).toEqual([]);
  });

  it('building sites and works are busy only while their crews add work', () => {
    const before = withWorks(withBuilding(emptySnapshot(1), 'site', { constructionWorkSeconds: 2 }), 'works-1', { workOnStepSeconds: 1 });
    const after = withWorks(withBuilding(emptySnapshot(2), 'site', { constructionWorkSeconds: 2.1 }), 'works-1', { workOnStepSeconds: 1 });
    expect(describeActivity(before, after, fullSpeedTilesPerTick).map((activity) => `${activity.kind}:${activity.key}`)).toEqual(['construction:site']);
  });

  it('rolling carts and ships under way are busy; standing ones are not', () => {
    const snapshot = withShip(withShip(withCart(withCart(emptySnapshot(1), 'rolling', { isMoving: true, isLoaded: true }), 'parked', {}), 'sailing', {}), 'docked', { dockedAtHarbourId: 'harbour-1' });
    const keys = describeActivity(snapshot, { ...snapshot, tick: 2 }, fullSpeedTilesPerTick).map((activity) => activity.key);
    expect(keys).toEqual(['rolling', 'sailing']);
  });

  it('an airship under way purrs rather than creaks', () => {
    const snapshot = withShip(emptySnapshot(1), 'flying', { vessel: 'airship' });
    expect(describeActivity(snapshot, { ...snapshot, tick: 2 }, fullSpeedTilesPerTick)).toMatchObject([{ key: 'flying', kind: 'airship' }]);
  });
});
