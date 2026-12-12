import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { playThrough } from '../playthrough/scriptedPlayer';
import { shipOreHomePlan } from '../playthrough/verticalSlicePlans';
import { harvestPaceOf } from '../../src/simulation/naturalResources/naturalResourceSystem';

it('debug1', () => {
  const game = new PlaythroughGame(1);
  playThrough(game, shipOreHomePlan(), { timeLimitSeconds: 40 * 60 });
  const s = game.state;
  const iron = game.ironIsland().id;
  for (const b of Object.values(s.buildings).filter((b) => b.islandId !== iron && true)) console.log('home', b.kind, harvestPaceOf(s, b), JSON.stringify(b.production), JSON.stringify(b.tile), JSON.stringify(b.storage), b.assignedWorkerIds.length);
  console.log('homeworkers', Object.values(s.workers).filter((w) => w.islandId !== iron).length);
  for (const r of Object.values(s.railways)) { for (const st of Object.values(r.stations)) console.log('home station', JSON.stringify(st.storage)); for (const t of Object.values(r.trains)) console.log('home train', JSON.stringify(t.cargo)); }
  for (const r of Object.values(s.seaRoutes ?? {})) console.log('route', JSON.stringify(r).slice(0, 800));
  console.log('stats', JSON.stringify(s.statistics));
  console.log('keys', Object.keys(s).join(','));
  console.log('routes', JSON.stringify((s as unknown as Record<string, unknown>).shipping).slice(0, 1500));
  for (const b of Object.values(s.buildings).filter((b) => b.islandId === iron)) console.log(b.kind, b.id, JSON.stringify(b.tile), JSON.stringify(b.storage), JSON.stringify(b.production), JSON.stringify(b.construction), b.assignedWorkerIds.length, JSON.stringify(b.housing));
  for (const w of Object.values(s.workers).filter((w) => w.islandId === iron)) console.log('worker', JSON.stringify(w).slice(0, 300));
  console.log('nat', JSON.stringify((s as unknown as Record<string, unknown>).naturalResources)?.slice(0, 300));
  for (const sh of Object.values((s as unknown as { ships?: Record<string, unknown> }).ships ?? {})) console.log('ship', JSON.stringify(sh).slice(0, 400));
});
