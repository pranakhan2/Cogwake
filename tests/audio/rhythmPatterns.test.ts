// Train chuffs follow the train's real speed, within comfortable limits.

import { describe, expect, it } from 'vitest';
import { secondsBetweenChuffs, secondsBetweenRailJoints, workRhythms } from '../../src/audio/world/rhythmPatterns';
import { soundCatalogue } from '../../src/audio/soundCatalogue';

describe('rhythms', () => {
  it('a faster train chuffs faster', () => {
    expect(secondsBetweenChuffs(4)).toBeLessThan(secondsBetweenChuffs(1));
  });

  it('chuffs never come so fast they buzz, nor so slow they stop', () => {
    expect(secondsBetweenChuffs(100)).toBeCloseTo(1 / 7);
    expect(secondsBetweenChuffs(0.01)).toBeCloseTo(1 / 0.8);
  });

  it('a crawling train does not clatter', () => {
    expect(secondsBetweenRailJoints(0.1)).toBeNull();
    expect(secondsBetweenRailJoints(2)).toBeCloseTo(1);
  });

  it('every stroke of every work rhythm is a sound in the catalogue, with a positive gap', () => {
    for (const steps of Object.values(workRhythms)) {
      for (const step of steps ?? []) {
        expect(soundCatalogue[step.sound]).toBeDefined();
        expect(step.gapSeconds).toBeGreaterThan(0);
      }
    }
  });
});
