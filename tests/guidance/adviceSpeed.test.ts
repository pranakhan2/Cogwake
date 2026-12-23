// How long Ada takes to make up her mind. The goal card asks her about once a second
// while the game is being drawn, so an answer has to fit well inside one
// drawn frame, even with three islands settled and sites to weigh up on
// each. The bound is loose, since test machines are shared.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { testSeed } from '../helpers/testWorld';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterThree } from './chapterThreeStart';
import { followTheGoalCard } from './guidedPlayer';

const oneFrameMilliseconds = 16;
const secondsPlayedFirst = 120;
const answersTimed = 40;

describe('the speed of advice', () => {
  it('is well inside one frame while goods are being brought home from a third island', () => {
    const game = new PlaythroughGame(testSeed, startOfChapterThree(testSeed));
    followTheGoalCard(game, secondsPlayedFirst, 'clayHome');
    const times = Array.from({ length: answersTimed }, () => {
      game.waitOneSecond();
      const started = performance.now();
      adviseOnCurrentGoal(game.state, gameData);
      return performance.now() - started;
    }).sort((first, second) => first - second);
    const median = times[Math.floor(answersTimed / 2)] ?? Number.POSITIVE_INFINITY;
    console.log(`advice in chapter 3: median ${median.toFixed(1)} ms, worst ${(times.at(-1) ?? 0).toFixed(1)} ms`);
    // Measured about 3 ms here. When every answer searched the land afresh it was about 40.
    expect(median).toBeLessThan(oneFrameMilliseconds);
  });
});
