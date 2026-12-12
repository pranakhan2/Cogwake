import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { playThrough } from '../playthrough/scriptedPlayer';
import { shipOreHomePlan } from '../playthrough/verticalSlicePlans';

it('d5', () => {
  const game = new PlaythroughGame(5);
  playThrough(game, shipOreHomePlan(), { timeLimitSeconds: 40 * 60 });
  const s = game.state;
  for (const b of Object.values(s.buildings)) console.log('B', b.id, b.kind, b.islandId, JSON.stringify(b.tile), JSON.stringify(b.storage), b.assignedWorkerIds.length, JSON.stringify(b.production?.stall), b.production?.completedCycles, b.construction ? 'site' : '');
  for (const r of Object.values(s.seaRoutes ?? {})) console.log('R', JSON.stringify((r as unknown as Record<string, unknown>).manifest ?? Object.keys(r as object)));
  console.log('stats', JSON.stringify(s.statistics));
});
