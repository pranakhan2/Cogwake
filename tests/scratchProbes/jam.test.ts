import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { networkOf, isJunction, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const out = '/tmp/claude-0/s/395236309079/scratchpad/probe/jam.txt';
it.skipIf(process.env.PROBE_JAM === undefined)('jam', () => {
  writeFileSync(out, '');
  const [start, seed, at] = process.env.PROBE_JAM!.split('-').map(Number) as [number, number, number];
  const game = new PlaythroughGame(seed);
  wrongStarts[start]!.play(game);
  followTheGoalCard(game, at);
  const railway = game.state.railways['island-home']!;
  const network = networkOf(railway);
  const trains = Object.values(railway.trains);
  const trailKeys = new Map<string, string>();
  for (const train of trains) train.trail.tiles.forEach((tile, index) => trailKeys.set(`${tile.column},${tile.row}`, index === 0 ? 'F' : 't'));
  const stationKeys = new Set(Object.values(railway.stations).map((s) => `${s.tile.column},${s.tile.row}`));
  const tiles = network.tiles.map((t) => t.tile);
  const cols = tiles.map((t) => t.column), rows = tiles.map((t) => t.row);
  for (let row = Math.min(...rows); row <= Math.max(...rows); row += 1) {
    let line = `${String(row).padStart(3)} `;
    for (let column = Math.min(...cols); column <= Math.max(...cols); column += 1) {
      const key = `${column},${row}`;
      const index = network.indexByKey.get(key);
      line += trailKeys.get(key) ?? (index === undefined ? '.' : isJunction(network, index) ? (shapeOf(network, index) === 'diverge' ? 'D' : 'M') : stationKeys.has(key) ? 'S' : '#');
    }
    appendFileSync(out, line + '\n');
  }
  appendFileSync(out, `cols from ${Math.min(...cols)}\n`);
  for (const train of trains) appendFileSync(out, `${train.id} wagons ${train.wagons.length} hold ${train.holdReason} trail ${JSON.stringify(train.trail.tiles)}\n`);
}, 900000);
