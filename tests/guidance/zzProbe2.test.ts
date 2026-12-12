import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { previewStation, previewTrack } from '../../src/simulation';
import { homeLoopPlanOf } from '../../src/interface/guidance/homeLoopPlan';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from './guidedPlayer';
import { wrongStarts } from './wrongStarts';

it('probe2', () => {
  const out: unknown[][] = [];
  const game = new PlaythroughGame(Number(process.env.SEED ?? 1));
  wrongStarts.find((start) => start.name.includes(process.env.START ?? 'owner'))!.play(game);
  followTheGoalCard(game, Number(process.env.UNTIL ?? 60));
  const plan = homeLoopPlanOf(game.state, gameData)!;
  out.push(['plan stations', JSON.stringify([plan.depotStationTile, plan.distantStationTile])]);
  out.push(['firstRefusals', JSON.stringify(previewTrack(game.state, gameData, plan.firstStretch).plan.refusals)]);
  out.push(['loopAround', JSON.stringify(plan.tiles)]);
  out.push(['first', JSON.stringify(plan.firstStretch)]);
  for (const tile of [plan.depotStationTile, plan.distantStationTile]) out.push(['preview', JSON.stringify(previewStation(game.state, gameData, tile))]);
  const railway = Object.values(game.state.railways)[0];
  out.push(['main', JSON.stringify(railway?.mainLine.tiles.map((t) => t.tile))]);
  out.push(['roads', JSON.stringify(Object.keys(game.state.roads.tilesByKey))]);
  out.push(['buildings', JSON.stringify(Object.values(game.state.buildings).map((b) => [b.id, b.kind, b.tile]))]);
  writeFileSync('/tmp/claude-0/s/395236309079/scratchpad/probe2.txt', out.map((line) => line.join(' ')).join('\n'));
}, 600000);
