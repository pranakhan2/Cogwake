import { test } from 'vitest';
import { PlaythroughGame } from './playthroughGame';
import { playThrough } from './scriptedPlayer';
import { shipOreHomePlan, smeltOnIronIslandPlan } from './verticalSlicePlans';
const verticalSlicePlan = import.meta.env.PLAN === 'iron' ? smeltOnIronIslandPlan : shipOreHomePlan;
test('monitor', () => {
  const from = Number(import.meta.env.FROM ?? 1), to = Number(import.meta.env.TO ?? 6);
  const out: string[] = [];
  for (let seed = from; seed <= to; seed++) {
    const game = new PlaythroughGame(seed);
    const since = new Map<string, { kind: string; t: number; leg: number }>();
    const flagged = new Set<string>();
    const orig = game.waitOneSecond.bind(game);
    game.waitOneSecond = () => {
      orig();
      const t = game.elapsedSeconds;
      for (const w of Object.values(game.state.workers)) {
        const a = w.activity;
        const leg = 'journey' in a ? a.journey.currentLegIndex : -1;
        const prev = since.get(w.id);
        if (!prev || prev.kind !== a.kind || prev.leg !== leg) { since.set(w.id, { kind: a.kind, t, leg }); continue; }
        const limit = a.kind === 'atHome' && w.workplaceId === null ? Infinity : a.kind === 'atWork' ? 100 : a.kind === 'atHome' ? 30 : a.kind === 'idle' ? 2 : 120;
        if (t - prev.t > limit && !flagged.has(w.id + a.kind)) {
          flagged.add(w.id + a.kind);
          out.push(`seed ${seed} t=${t} ${w.id} stuck ${a.kind} for ${t - prev.t}s workplace=${w.workplaceId} pos=${JSON.stringify(w.position)}`);
        }
      }
      // station platforms with goods sitting for long
    };
    const tl = playThrough(game, verticalSlicePlan(), { timeLimitSeconds: 3600 });
    out.push(`seed ${seed} finished ${tl.finishedAtSeconds}`);
  }
  console.log(out.join('\n'));
}, 600000);
