import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { islandStorageTotals } from '../../src/simulation';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

it('g', () => {
  const env = import.meta.env as Record<string, string | undefined>;
  const start = wrongStarts.find((w) => w.name.includes(env.WS ?? 'nobody to work')) ?? wrongStarts[0];
  const game = new PlaythroughGame(Number(env.SEED ?? 5));
  start?.play(game);
  followTheGoalCard(game, Number(env.SECS ?? 26));
  const s = game.state;
  const advice = adviseOnCurrentGoal(s, gameData);
  console.log('ADV', advice.id, advice.text, JSON.stringify(advice.action));
  for (const isl of Object.keys(s.islands)) console.log('STORE', isl, JSON.stringify(islandStorageTotals(s, gameData, isl)));
  for (const b of Object.values(s.buildings)) console.log('B', b.id, b.kind, b.islandId.slice(7), JSON.stringify(b.tile), JSON.stringify(b.storage), b.assignedWorkerIds.length, b.housing?.residentWorkerIds.length, JSON.stringify(b.production?.stall), b.construction ? 'site' : '');
  for (const r of Object.values(s.railways)) { console.log('RL', r.mainLine.isLoop, r.mainLine.tiles.length, JSON.stringify(r.firstTrainGrant)); for (const st of Object.values(r.stations)) console.log('S', JSON.stringify(st).slice(0, 200)); for (const t of Object.values(r.trains)) console.log('T', JSON.stringify(t).slice(0, 400)); }
  console.log('SEA', JSON.stringify(s.seaRoutes).slice(0, 800));
  console.log('ROADS', Object.keys(s.roads.tilesByKey).join(' '));
  console.log('NR', JSON.stringify(s.naturalResources.producers));
  console.log('PROD', JSON.stringify(Object.values(s.buildings).map((b) => [b.id, b.production])));
  console.log('stats', JSON.stringify(s.statistics).slice(0, 400));
});

import { acceptableSites } from '../../src/interface/guidance/buildingSites';
import { isBeyondCartReach, isInCartReach } from '../../src/interface/guidance/travelReach';
it('feasible', () => {
  const env = import.meta.env as Record<string, string | undefined>;
  const start = wrongStarts.find((w) => w.name.includes(env.WS ?? 'nobody to work')) ?? wrongStarts[0];
  const game = new PlaythroughGame(Number(env.SEED ?? 5));
  start?.play(game);
  followTheGoalCard(game, Number(env.SECS ?? 26));
  const s = game.state;
  const stores = Object.values(s.buildings).filter((b) => b.kind === 'depot');
  const r = s.railways['island-home'];
  if (!r) return;
  for (const kind of ['lumberCamp', 'quarry', 'farm'] as const) {
    const beyond = acceptableSites(s, gameData, kind, 'island-home').filter((site) => stores.every((d) => isBeyondCartReach(s, gameData, d.tile, site)));
    const tiles = r.mainLine.tiles.filter((t) => beyond.some((site) => isInCartReach(s, gameData, t, site)));
    console.log('FEAS', kind, beyond.length, tiles.length, JSON.stringify(tiles.slice(0, 5)));
  }
});
it('workers', () => {
  const env = import.meta.env as Record<string, string | undefined>;
  const start = wrongStarts.find((w) => w.name.includes(env.WS ?? 'nobody to work')) ?? wrongStarts[0];
  const game = new PlaythroughGame(Number(env.SEED ?? 5));
  start?.play(game);
  followTheGoalCard(game, Number(env.SECS ?? 26));
  for (const w of Object.values(game.state.workers)) console.log('W', w.id, w.homeId ?? '', w.workplaceId, JSON.stringify(w.activity).slice(0, 200), JSON.stringify(w).slice(0, 300));
});
