import { test } from 'vitest';
import { PlaythroughGame } from './playthroughGame';
import { playThrough } from './scriptedPlayer';
import { shipOreHomePlan, smeltOnIronIslandPlan } from './verticalSlicePlans';
const verticalSlicePlan = import.meta.env.PLAN === 'iron' ? smeltOnIronIslandPlan : shipOreHomePlan;
const seed = Number(process.env.SEED ?? 1);
test('debug2', () => {
  const game = new PlaythroughGame(seed);
  const plan = verticalSlicePlan();
  // play in chunks of 60s and print a summary each minute
  let limit = 60;
  // reuse playThrough repeatedly is not possible (stateful). Use a wrapper: patch waitOneSecond.
  const orig = game.waitOneSecond.bind(game);
  game.waitOneSecond = () => {
    orig();
    const t = game.elapsedSeconds;
    if (t % 60 === 0) {
      const s = game.state;
      const parts: string[] = [`t=${t/60}min m=${game.currentMilestoneId()} ${game.milestoneProgressText()}`];
      for (const b of Object.values(s.buildings)) {
        if (['smelter','ironMine','harbour','depot','farm','lumberCamp','quarry'].includes(b.kind) || (b.kind==='cottage' && !b.housing?.residentsAreFed)) {
          parts.push(`${b.kind}@${b.tile.column},${b.tile.row}${b.islandId==='island-iron'?'(I)':''}: ${JSON.stringify(b.storage)} w${b.assignedWorkerIds.length}${b.production?` ${b.production.stall} c${b.production.completedCycles}`:''}${b.housing?` fed=${b.housing.residentsAreFed}`:''}`);
        }
      }
      for (const r of Object.values(s.seaRoutes)) parts.push(`ship ${JSON.stringify(r.ship.cargo)} ${r.ship.travelDirection} docked=${r.ship.dockedAt?.harbourId ?? '-'}`);
      for (const l of Object.values(s.trainLines)) parts.push(`train ${JSON.stringify(l.train.cargo)}`);
      const unemployed = Object.values(s.workers).filter(w=>w.workplaceId===null).length;
      parts.push(`unemployed=${unemployed}/${Object.keys(s.workers).length}`);
      console.log(parts.join('\n   '));
    }
  };
  const t = playThrough(game, plan, {timeLimitSeconds: Number(process.env.LIMIT ?? 3600)});
  console.log(t.stuckOn, JSON.stringify(t.steps));
});
