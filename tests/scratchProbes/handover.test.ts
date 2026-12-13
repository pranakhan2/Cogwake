import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { JourneyPlanner } from '../../src/simulation/population/journeyPlanner';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const out = '/tmp/claude-0/s/395236309079/scratchpad/probe/handover.txt';
it.skipIf(process.env.PROBE_HANDOVER === undefined)('handover', () => {
  writeFileSync(out, '');
  const game = new PlaythroughGame(3);
  wrongStarts[4]!.play(game);
  followTheGoalCard(game, 3000);
  for (let second = 0; second < 60; second += 1) {
    followTheGoalCard(game, game.elapsedSeconds + 1);
    const state = game.state;
    const planner = new JourneyPlanner(state, gameData);
    const quarry = state.buildings['building-15']!;
    const idle = state.workers['worker-45']!;
    const own = planner.plan(idle.islandId, state.buildings[idle.homeId]!.tile, 'toWork', quarry as never);
    const holders = quarry.assignedWorkerIds.map((id) => { const w = state.workers[id]!; const t = planner.plan(w.islandId, state.buildings[w.homeId]!.tile, 'toWork', quarry as never); return `${id} ${w.activity.kind} ${t?.estimatedSeconds}`; });
    appendFileSync(out, `${state.tick} idle ${idle.activity.kind} work ${idle.workplaceId} own ${own?.estimatedSeconds} | ${holders.join(' | ')}\n`);
  }
}, 900000);
