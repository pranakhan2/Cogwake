import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createBuilderStation } from '../../src/presentation/entities/construction/builderStations';
import { WorksCrews } from '../../src/presentation/entities/construction/WorksCrews';
import { CartGait, fastestDrawnWheelTurnRate } from '../../src/presentation/entities/roads/CartGait';
import { advanceWalk, hipDip, type WalkState } from '../../src/presentation/models/animation/walkCycle';
import { cartWheelRadius } from '../../src/presentation/models/vehicles/handCart';
import type { GameState, Worker } from '../../src/simulation';

const frameSeconds = 1 / 30;

function walkFor(walk: WalkState, speed: number, seconds: number): void {
  for (let elapsed = 0; elapsed < seconds; elapsed += frameSeconds) {
    advanceWalk(walk, speed, 0.06, frameSeconds);
  }
}

describe('the walk cycle', () => {
  it('strides on while moving and holds still once standing', () => {
    const walk: WalkState = { stridePhase: 0, legSwing: 0 };
    walkFor(walk, 0.6, 1);
    expect(walk.legSwing).toBeGreaterThan(0.6);
    expect(walk.stridePhase).not.toBe(0);
    walkFor(walk, 0, 2);
    const phaseAtRest = walk.stridePhase;
    walkFor(walk, 0, 1);
    expect(walk.stridePhase).toBe(phaseAtRest);
    expect(walk.legSwing).toBeLessThan(0.01);
    expect(hipDip(walk, 0.06)).toBeCloseTo(0, 4);
  });

  it('reaches further when hurrying rather than only spinning faster', () => {
    const strolling: WalkState = { stridePhase: 0, legSwing: 0 };
    const hurrying: WalkState = { stridePhase: 0, legSwing: 0 };
    walkFor(strolling, 0.45, 2);
    walkFor(hurrying, 1.4, 2);
    expect(hurrying.legSwing).toBeGreaterThan(strolling.legSwing + 0.15);
  });
});

describe('a cart pusher', () => {
  const roll = (gait: CartGait, tilesPerSecond: number, seconds: number, isLoaded = false, slope = 0) => {
    for (let elapsed = 0; elapsed < seconds; elapsed += frameSeconds) {
      gait.advance({ distanceTiles: tilesPerSecond * frameSeconds, isLoaded, slope }, frameSeconds);
    }
  };

  it('turns the wheels by the distance rolled at a slow push', () => {
    const gait = new CartGait(0.3);
    const before = gait.wheelAngle;
    const slowPush = 0.1;
    roll(gait, slowPush, 2);
    expect(gait.wheelAngle - before).toBeCloseTo((slowPush * 2) / cartWheelRadius, 0);
  });

  it('never draws the wheels turning so fast that their spokes seem to flip', () => {
    const gait = new CartGait(0.3);
    const before = gait.wheelAngle;
    roll(gait, 1.2, 2);
    expect(gait.wheelAngle - before).toBeCloseTo(fastestDrawnWheelTurnRate * 2, 0);
  });

  it('stands still, upright and with legs together, once the cart stops', () => {
    const gait = new CartGait(0.7);
    roll(gait, 1, 2);
    roll(gait, 0, 3);
    const wheels = gait.wheelAngle;
    const stride = gait.walk.stridePhase;
    roll(gait, 0, 1);
    expect(gait.wheelAngle).toBe(wheels);
    expect(gait.walk.stridePhase).toBe(stride);
    expect(gait.walk.legSwing).toBeLessThan(0.01);
    expect(gait.lean).toBeLessThan(0);
  });

  it('leans harder with a load, and harder again uphill', () => {
    const empty = new CartGait(0.1);
    const loaded = new CartGait(0.1);
    const loadedUphill = new CartGait(0.1);
    roll(empty, 0.8, 3);
    roll(loaded, 0.8, 3, true);
    roll(loadedUphill, 0.8, 3, true, 0.2);
    expect(loaded.lean).toBeGreaterThan(empty.lean);
    expect(loadedUphill.lean).toBeGreaterThan(loaded.lean);
  });

  it('starts at its own point of the stride, so carts never march in step', () => {
    expect(new CartGait(0.2).walk.stridePhase).not.toBe(new CartGait(0.6).walk.stridePhase);
  });
});

describe('a works crew', () => {
  const builder = (id: string, activity: Worker['activity']['kind']) => ({ id, workplaceId: 'works-1', activity: { kind: activity } }) as unknown as Worker;
  const state = {
    works: {
      'works-1': { id: 'works-1', remainingSteps: [{ tiles: [{ column: 4, row: 7 }, { column: 5, row: 7 }] }], builderWorkerIds: ['worker-1', 'worker-2', 'worker-3'] },
    },
    workers: { 'worker-1': builder('worker-1', 'atWork'), 'worker-2': builder('worker-2', 'atWork'), 'worker-3': builder('worker-3', 'walking') },
  } as unknown as GameState;

  it('hammers either side of the stretch being laid, facing it', () => {
    const crews = new WorksCrews(() => 0.1);
    crews.beginFrame(state);
    const target = new Vector3();
    const stations = ['worker-1', 'worker-2'].map((id) => {
      const station = crews.stationOf(state.workers[id] as Worker, target, createBuilderStation());
      return { station, row: target.z, column: target.x };
    });
    for (const { station, row, column } of stations) {
      expect(station?.armWork).toBe('hammering');
      expect(Math.abs(row - 7)).toBeCloseTo(0.26, 2);
      expect(column).toBeCloseTo(4, 5);
      // Facing back across the stretch, towards its middle line.
      expect(Math.sign(station?.facingZ ?? 0)).toBe(Math.sign(7 - row));
    }
    expect(stations[0]?.row).not.toBeCloseTo(stations[1]?.row ?? 0, 3);
  });

  it('leaves builders on their way to walk as usual', () => {
    const crews = new WorksCrews(() => 0);
    crews.beginFrame(state);
    expect(crews.stationOf(state.workers['worker-3'] as Worker, new Vector3(), createBuilderStation())).toBeNull();
  });
});
