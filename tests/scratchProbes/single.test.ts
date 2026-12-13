import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { hubsServing } from '../../src/interface/queries/cartService';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const out = `/tmp/claude-0/s/395236309079/scratchpad/probe/single-${process.env.PROBE_START ?? 0}-${process.env.PROBE_SEED}.txt`;
const start = Number(process.env.PROBE_START ?? 0);
const seed = Number(process.env.PROBE_SEED ?? 1);
const seconds = Number(process.env.PROBE_SECONDS ?? 2400);
it.skipIf(process.env.PROBE_SEED === undefined)('single probe', () => {
  writeFileSync(out, '');
  const game = new PlaythroughGame(seed);
  wrongStarts[start]!.play(game);
  const record = followTheGoalCard(game, seconds);
  appendFileSync(out, record.log.filter((line) => !/plods on|Settlers are/.test(line)).join('\n') + `\nstuck ${record.longestStuckSeconds} ${record.stuckOn}\n`);
  for (const building of Object.values(game.state.buildings)) {
    if (building.kind !== 'cottage') {
      appendFileSync(out, `${building.kind} ${building.islandId} ${building.tile.column},${building.tile.row} storage ${JSON.stringify(building.storage)} hubs ${hubsServing(game.state, gameData, building.id).map((hub) => JSON.stringify(hub).slice(0, 80)).join(' | ')}\n`);
    }
  }
  for (const railway of Object.values(game.state.railways)) for (const train of Object.values(railway.trains)) appendFileSync(out, 'TRAIN ' + JSON.stringify(train).slice(0, 1500) + '\n');
  for (const railway of Object.values(game.state.railways)) for (const station of Object.values(railway.stations)) appendFileSync(out, JSON.stringify(station).slice(0, 600) + '\n');
}, 1_800_000);
