import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { playThrough } from '../playthrough/scriptedPlayer';
import { shipOreHomePlan } from '../playthrough/verticalSlicePlans';
import { harvestPaceOf } from '../../src/simulation';

it('d2', () => {
  const game = new PlaythroughGame(2);
  playThrough(game, shipOreHomePlan(), { timeLimitSeconds: 20 * 60 });
  const s = game.state;
  for (const b of Object.values(s.buildings)) console.log('B', b.kind, JSON.stringify(b.tile), JSON.stringify(b.storage), b.assignedWorkerIds.length, harvestPaceOf(s, b), JSON.stringify(b.production?.stall), b.production?.completedCycles, b.construction ? 'site' : '');
  for (const st of Object.values(s.railways[game.homeIsland().id]?.stations ?? {})) console.log('S', JSON.stringify(st.tile), JSON.stringify(st.storage));
  console.log('stats', JSON.stringify(s.statistics));
  console.log('works', JSON.stringify(Object.values(s.works).map((w) => [w.kind, w.remainingSteps.length])));
});
