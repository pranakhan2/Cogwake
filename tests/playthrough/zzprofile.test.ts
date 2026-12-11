import { test } from 'vitest';
import { gameData } from '../../src/game-data';
import { simulationSystemsInOrder } from '../../src/simulation';
import { PlaythroughGame } from './playthroughGame';
import { playThrough } from './scriptedPlayer';
import { shipOreHomePlan } from './verticalSlicePlans';
test('profile', () => {
  const game = new PlaythroughGame(2);
  const totals = new Map<string, number>();
  const sim = game.simulation as unknown as { runOneTick: () => void; gameState: any };
  (sim as any).runOneTick = function () {
    for (const w of Object.values(this.gameState.workers) as any[]) w.previousPosition = w.position;
    for (const system of simulationSystemsInOrder) {
      const t0 = performance.now();
      system(this.gameState, gameData);
      totals.set(system.name, (totals.get(system.name) ?? 0) + performance.now() - t0);
    }
    this.gameState.tick += 1;
  };
  const t0 = performance.now();
  playThrough(game, shipOreHomePlan(), { timeLimitSeconds: 3600 });
  console.log('total', (performance.now()-t0).toFixed(0), [...totals].map(([k,v])=>`${k}=${v.toFixed(0)}`).join(' '));
});
