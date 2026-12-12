// However busy the world, the mix stays a handful of clear voices.

import { describe, expect, it } from 'vitest';
import { VoiceLimiter } from '../../src/audio/engine/VoiceLimiter';

const rules = (name: string) => (name === 'thud' ? { maxVoices: 2, cooldownSeconds: 0.25 } : { maxVoices: 10, cooldownSeconds: 0 });

describe('voice limiting', () => {
  it('a sound may not start again within its cooldown', () => {
    const limiter = new VoiceLimiter(rules, 20);
    limiter.start('thud', 1, 1.1);
    expect(limiter.refusalFor('thud', 1.2)).toBe('coolingDown');
    expect(limiter.refusalFor('thud', 1.25)).toBeNull();
  });

  it('a sound may not have more voices than its limit until one ends', () => {
    const limiter = new VoiceLimiter(rules, 20);
    limiter.start('thud', 0, 2);
    limiter.start('thud', 0.5, 2);
    expect(limiter.refusalFor('thud', 1)).toBe('tooManyOfThisSound');
    expect(limiter.refusalFor('thud', 2)).toBeNull();
  });

  it('all sounds together stay under the overall cap', () => {
    const limiter = new VoiceLimiter(rules, 3);
    ['a', 'b', 'c'].forEach((name) => limiter.start(name, 0, 5));
    expect(limiter.refusalFor('d', 1)).toBe('tooManyVoices');
    expect(limiter.activeAt(1).map((voice) => voice.name)).toEqual(['a', 'b', 'c']);
    expect(limiter.activeAt(5)).toEqual([]);
  });

  it('twenty carts thudding within a fifth of a second play as one thud, not twenty', () => {
    const limiter = new VoiceLimiter(rules, 28);
    let played = 0;
    for (let cart = 0; cart < 20; cart += 1) {
      const now = cart * 0.01;
      if (limiter.refusalFor('thud', now) === null) {
        limiter.start('thud', now, now + 0.2);
        played += 1;
      }
    }
    expect(played).toBe(1);
    expect(limiter.refusalFor('thud', 0.3)).toBeNull();
  });
});
