import { test } from 'vitest';
import { PlaythroughGame } from './playthroughGame';
import { playThrough } from './scriptedPlayer';
import { shipOreHomePlan, smeltOnIronIslandPlan } from './verticalSlicePlans';
const verticalSlicePlan = import.meta.env.PLAN === 'iron' ? smeltOnIronIslandPlan : shipOreHomePlan;
test('many', () => {
  const from = Number(import.meta.env.FROM ?? 1), to = Number(import.meta.env.TO ?? 12);
  const rows: string[] = [];
  for (let seed = from; seed <= to; seed++) {
    try {
      const t = playThrough(new PlaythroughGame(seed), verticalSlicePlan(), { timeLimitSeconds: 3600 });
      rows.push(`${seed}: ${t.milestones.map(m => m.completedAtSeconds === null ? '--' : (m.completedAtSeconds/60).toFixed(1)).join(' ')} ${t.stuckOn ?? ''}`);
    } catch (e) { rows.push(`${seed}: ERROR ${(e as Error).message}`); }
  }
  console.log(rows.join('\n'));
}, 600000);
