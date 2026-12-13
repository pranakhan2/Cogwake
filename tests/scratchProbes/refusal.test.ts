import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { homeLoopPlanOf } from '../../src/interface/guidance/homeLoopPlan';
import { planDrawnCircuit } from '../../src/simulation';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const out = '/tmp/claude-0/s/395236309079/scratchpad/probe/refusal.txt';
it.skipIf(process.env.PROBE_REFUSAL === undefined)('refusal', () => {
  writeFileSync(out, '');
  const game = new PlaythroughGame(Number(process.env.PROBE_SEED));
  wrongStarts[Number(process.env.PROBE_START ?? 0)]!.play(game);
  followTheGoalCard(game, Number(process.env.PROBE_REFUSAL));
  const plan = homeLoopPlanOf(game.state, gameData)!;
  const circuit = planDrawnCircuit(game.state, gameData, plan.tiles);
  appendFileSync(out, `${JSON.stringify(circuit.refusals)}\nroads ${Object.keys(game.state.roads.tilesByKey).join(' ')}\nloop ${plan.tiles.map((t) => t.column + ',' + t.row).join(' ')}\n`);
}, 900000);
