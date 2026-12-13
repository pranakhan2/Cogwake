import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { adviseOnFoothold } from '../../src/interface/guidance/seaGoalAdvice';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const out = '/tmp/claude-0/s/395236309079/scratchpad/probe/trace.txt';
it.skipIf(process.env.PROBE_TRACE === undefined)('trace', () => {
  writeFileSync(out, '');
  const game = new PlaythroughGame(Number(process.env.PROBE_SEED));
  wrongStarts[Number(process.env.PROBE_START ?? 0)]!.play(game);
  const [from, to] = (process.env.PROBE_TRACE ?? '0-60').split('-').map(Number) as [number, number];
  followTheGoalCard(game, from);
  while (game.elapsedSeconds < to) {
    const advice = adviseOnCurrentGoal(game.state, gameData);
    appendFileSync(out, `${game.elapsedSeconds} ${advice.id} ${advice.text.slice(0, 60)} ${JSON.stringify(advice.action)} ${JSON.stringify(advice.action?.kind === 'build' ? suggestedSites(game.state, gameData, advice.action).slice(0, 3) : null)}\n`);
    followTheGoalCard(game, game.elapsedSeconds + 1);
  }
  for (const building of Object.values(game.state.buildings)) {
    appendFileSync(out, `${building.id} ${building.kind} ${building.tile.column},${building.tile.row} workers ${building.assignedWorkerIds.length} residents ${building.housing?.residentWorkerIds.length ?? '-'} storage ${JSON.stringify(building.storage)} production ${JSON.stringify(building.production)}\n`);
  }
  { const inner = adviseOnFoothold(game.state, gameData, game.state.progression.currentMilestoneProgress ?? { achieved: 0, required: 1 }); appendFileSync(out, `foothold advice ${inner.id} ${inner.text} ${JSON.stringify(inner.action)}\n`); }
  appendFileSync(out, `goal ${JSON.stringify(game.state.progression.currentMilestoneProgress)} ${game.currentMilestoneId()}\n`);
  for (const route of Object.values(game.state.seaRoutes)) appendFileSync(out, JSON.stringify(route).slice(0, 800) + '\n');
  for (const worker of Object.values(game.state.workers)) appendFileSync(out, `${worker.id} home ${worker.homeId} work ${worker.workplaceId}\n`);
}, 900000);
