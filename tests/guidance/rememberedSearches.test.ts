// The goal card's searches for a side loop, taken a little in each drawn
// frame: put down when the time is up, taken up again where they stopped,
// finding what one long look would have found, and begun afresh only when
// the ground changes.

import { describe, expect, it } from 'vitest';
import { rememberedWhileGroundStands, type Search } from '../../src/interface/guidance/rememberedSearches';
import { ifFoundWithin } from '../../src/interface/guidance/searchTime';
import { build, createSmallWorld } from '../helpers/smallWorld';

const triesNeeded = 5;

/** A search that finds how many tries it took; `begun` counts how often it was started. */
function countingSearch() {
  const counts = { begun: 0, tries: 0 };
  function* search(): Search<number> {
    counts.begun += 1;
    for (let tries = 0; tries < triesNeeded; tries += 1) {
      counts.tries += 1;
      yield;
    }
    return triesNeeded;
  }
  return { counts, search };
}

describe('a search the goal card remembers', () => {
  it('runs to its end when nobody is in a hurry, and only once', () => {
    const state = createSmallWorld();
    const { counts, search } = countingSearch();
    expect(rememberedWhileGroundStands(state, 'a way', search)).toBe(triesNeeded);
    expect(rememberedWhileGroundStands(state, 'a way', search)).toBe(triesNeeded);
    expect(counts).toEqual({ begun: 1, tries: triesNeeded });
  });

  it('carries on where it stopped when each look has time for one try', () => {
    const state = createSmallWorld();
    const { counts, search } = countingSearch();
    const look = () => ifFoundWithin(0, () => rememberedWhileGroundStands(state, 'a way', search));
    const looks = Array.from({ length: triesNeeded + 2 }, look);
    // One look for each try and one to finish, all out of time; the last finds it done.
    expect(looks).toEqual([...Array.from({ length: triesNeeded + 1 }, () => null), triesNeeded]);
    expect(counts).toEqual({ begun: 1, tries: triesNeeded });
  });

  it('is finished at once by whoever must have the answer now', () => {
    const state = createSmallWorld();
    const { counts, search } = countingSearch();
    expect(ifFoundWithin(0, () => rememberedWhileGroundStands(state, 'a way', search))).toBeNull();
    expect(rememberedWhileGroundStands(state, 'a way', search)).toBe(triesNeeded);
    expect(counts.begun).toBe(1);
  });

  it('starts again when a building goes up', () => {
    const state = createSmallWorld();
    const { counts, search } = countingSearch();
    ifFoundWithin(0, () => rememberedWhileGroundStands(state, 'a way', search));
    build(state, 'depot', 3, 3);
    expect(rememberedWhileGroundStands(state, 'a way', search)).toBe(triesNeeded);
    expect(counts.begun).toBe(2);
  });

  it('lets real faults through', () => {
    const fault = () => ifFoundWithin(0, () => { throw new Error('a real fault'); });
    expect(fault).toThrow('a real fault');
  });
});
