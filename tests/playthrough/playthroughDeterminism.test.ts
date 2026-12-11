// The simulation is deterministic: a whole playthrough comes out the same
// every time, and saving, quitting and reloading along the way changes nothing.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from './playthroughGame';
import { playThrough, type PlaythroughOptions } from './scriptedPlayer';
import { generousTimeLimitSeconds } from './sliceCompletion';
import { shipOreHomePlan } from './verticalSlicePlans';

const seedForRepeats = 7;
/** Reloads in every phase of the slice: before the railway, with trains running, with the ship at sea, while smelting. */
const reloadTimesSeconds = [90, 5 * 60 + 17, 10 * 60 + 3, 15 * 60, 18 * 60 + 41];

function playToTheEnd(options: PlaythroughOptions) {
  const game = new PlaythroughGame(seedForRepeats);
  const timeline = playThrough(game, shipOreHomePlan(), options);
  return { timeline, finalState: game.state };
}

describe('a whole playthrough', () => {
  it('plays out exactly the same way twice from the same seed', () => {
    const first = playToTheEnd({ timeLimitSeconds: generousTimeLimitSeconds });
    const second = playToTheEnd({ timeLimitSeconds: generousTimeLimitSeconds });
    expect(second.timeline).toEqual(first.timeline);
    expect(second.finalState).toEqual(first.finalState);
  });

  it('plays out the same when the player saves, quits and reloads along the way', () => {
    const uninterrupted = playToTheEnd({ timeLimitSeconds: generousTimeLimitSeconds });
    const reloaded = playToTheEnd({ timeLimitSeconds: generousTimeLimitSeconds, reloadAtSeconds: reloadTimesSeconds });
    expect(reloaded.timeline).toEqual(uninterrupted.timeline);
    expect(reloaded.finalState).toEqual(uninterrupted.finalState);
  });
});
