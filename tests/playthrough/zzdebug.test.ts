import { test } from 'vitest';
import { PlaythroughGame } from './playthroughGame';
import { playThrough } from './scriptedPlayer';
import { shipOreHomePlan, smeltOnIronIslandPlan } from './verticalSlicePlans';
const verticalSlicePlan = import.meta.env.PLAN === 'iron' ? smeltOnIronIslandPlan : shipOreHomePlan;
const seed = Number(process.env.SEED ?? 1);
const limit = Number(process.env.LIMIT ?? 900);
test('debug', () => {
  const game = new PlaythroughGame(seed);
  const t = playThrough(game, verticalSlicePlan(), {timeLimitSeconds: limit});
  console.log(JSON.stringify(t.milestones.map(m=>[m.milestoneId,m.completedAtSeconds])), t.stuckOn);
  const s = game.state;
  for (const b of Object.values(s.buildings)) {
    console.log(b.id, b.kind, b.islandId, JSON.stringify(b.tile), JSON.stringify(b.storage), 'workers', b.assignedWorkerIds.length, b.production ? `stall=${b.production.stall} cycles=${b.production.completedCycles}` : '', b.housing ? `fed=${b.housing.residentsAreFed}`:'');
  }
  for (const w of Object.values(s.workers)) console.log(w.id, w.homeId, w.workplaceId, w.activity.kind, JSON.stringify(w.position));
  for (const l of Object.values(s.trainLines)) console.log(l.id, l.stopStationIds, JSON.stringify(l.train.cargo), l.train.passengerWorkerIds.length);
  for (const r of Object.values(s.seaRoutes)) console.log(r.id, JSON.stringify(r.manifests), JSON.stringify(r.ship.cargo), r.waterPath.length);
  console.log(JSON.stringify(s.statistics));
});
