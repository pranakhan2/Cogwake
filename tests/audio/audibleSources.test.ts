// Only the nearest few of each kind are heard.

import { describe, expect, it } from 'vitest';
import type { Activity } from '../../src/audio/listening/worldActivity';
import { selectAudibleSources } from '../../src/audio/world/audibleSources';
import { loudestSourcesHeard } from '../../src/audio/world/rhythmPatterns';

function cart(key: string, column: number): Activity {
  return { key, kind: 'cart', position: { column, row: 0 }, intensity: 1, heavy: false };
}

describe('choosing what is heard', () => {
  it('of twenty carts, only the loudest few are heard, loudest first', () => {
    const carts = Array.from({ length: 20 }, (_, index) => cart(`cart-${index}`, index));
    const heard = selectAudibleSources(carts, (activity) => ({ gain: 1 - activity.position.column / 20, pan: 0 }), loudestSourcesHeard);
    const loudestFew = Array.from({ length: loudestSourcesHeard.cart }, (_, index) => `cart-${index}`);
    expect(heard.map((source) => source.activity.key)).toEqual(loudestFew);
    expect(loudestFew.length).toBeLessThan(5);
  });

  it('sources too quiet to matter are not heard at all', () => {
    const heard = selectAudibleSources([cart('far', 0)], () => ({ gain: 0.01, pan: 0 }), loudestSourcesHeard);
    expect(heard).toEqual([]);
  });

  it('each kind has its own allowance', () => {
    const train: Activity = { key: 'train-1', kind: 'train', position: { column: 0, row: 0 }, intensity: 1, heavy: false };
    const heard = selectAudibleSources([cart('a', 0), cart('b', 0), cart('c', 0), cart('d', 0), train], () => ({ gain: 0.5, pan: 0 }), loudestSourcesHeard);
    expect(heard.filter((source) => source.activity.kind === 'cart')).toHaveLength(loudestSourcesHeard.cart);
    expect(heard.filter((source) => source.activity.kind === 'train')).toHaveLength(1);
  });
});
