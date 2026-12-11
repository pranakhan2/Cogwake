import { it } from 'vitest';
import { gameData } from '../src/game-data';
import { finishLand, paintAttempt } from '../src/simulation/world/generateWorld';

it('debug', () => {
  const counts: number[] = [];
  for (let seed = 1; seed <= 150; seed++) {
    let used = -1;
    for (let attempt = 0; attempt < 60; attempt++) {
      const p = paintAttempt(seed, attempt, gameData);
      if (p !== null && finishLand(p, 0, gameData) !== null) { used = attempt; break; }
    }
    counts.push(used);
  }
  console.log('ATTEMPTS', JSON.stringify(counts));
}, 600000);
