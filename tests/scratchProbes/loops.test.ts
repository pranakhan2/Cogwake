import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { homeLoopPlanOf } from '../../src/interface/guidance/homeLoopPlan';
import { PlaythroughGame } from '../playthrough/playthroughGame';

const out = '/tmp/claude-0/s/395236309079/scratchpad/probe/loops.txt';
it.skipIf(process.env.PROBE_LOOPS === undefined)('loop lengths', () => {
  writeFileSync(out, '');
  for (let seed = 1; seed <= 12; seed += 1) {
    const game = new PlaythroughGame(seed);
    const plan = homeLoopPlanOf(game.state, gameData);
    appendFileSync(out, `seed ${seed} tiles ${plan?.tiles.length} kinds ${plan?.distantProducerKinds} depotStation ${JSON.stringify(plan?.depotStationTile)} distant ${JSON.stringify(plan?.distantStationTile)} wood ${JSON.stringify(game.state.buildings && Object.values(game.state.buildings).find((b) => b.kind === 'depot')?.storage)}\n`);
  }
}, 600000);
