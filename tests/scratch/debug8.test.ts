import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';
import { gameData } from '../../src/game-data';
import { cartViewOf, serviceOf } from '../../src/simulation';

it('debug', () => {
  const game = new PlaythroughGame(8);
  wrongStarts[1].play(game);
  followTheGoalCard(game, 600);
  const s = game.state;
  console.log('stats', JSON.stringify(s.statistics));
  const r0 = Object.values(s.railways)[0];
  let last = '';
  for (let i = 0; i < 70; i += 1) {
    game.waitOneSecond();
    const t = Object.values(r0.trains)[0];
    const line = `${JSON.stringify(r0.stations['railwayStation-12']?.storage)} ${JSON.stringify(r0.stations['railwayStation-10']?.storage)} ${JSON.stringify(t.cargo)} ${JSON.stringify(t.activity)} q14=${JSON.stringify(s.buildings['building-14']?.storage)} jobs=${Object.values(s.carts?.carts ?? {}).filter((c) => c.job !== null).map((c) => c.id + ':' + c.job?.kind + ':' + c.job?.pickupPlaceId + '>' + c.job?.dropoffPlaceId + ':' + c.job?.resource).join(',')}`;
    if (line !== last) console.log('T', i, line);
    last = line;
  }

  for (const r of Object.values(s.railways)) {
    for (const st of Object.values(r.stations)) console.log('station', st.id, JSON.stringify(st.tile), JSON.stringify(st.storage));
    for (const t of Object.values(r.trains)) console.log('train', t.id, JSON.stringify(t.activity), JSON.stringify(t.cargo), t.holdReason);
  }
  for (const b of Object.values(s.buildings)) console.log(b.kind, b.id, JSON.stringify(b.tile), JSON.stringify(b.storage), b.assignedWorkerIds.length, b.islandId);
  for (const c of Object.values(s.carts?.carts ?? {})) console.log('cart', c.id, c.homeId, JSON.stringify(c.job), c.leg ? 'leg' : '');
  for (const w of Object.values(s.workers)) console.log('worker', w.id, JSON.stringify(w).slice(0,250));
  for (const r of Object.values(s.railways)) for (const t of Object.values(r.trains)) console.log('trainfull', JSON.stringify(t).slice(0,600));
  console.log('q14', JSON.stringify(s.buildings['building-14']).slice(0,500));
  const view = cartViewOf(s, gameData);
  for (const p of view.places) { const sv = serviceOf(view, s.carts, p); console.log('svc', p.id, p.role, JSON.stringify(sv.collectedBy), JSON.stringify(Object.fromEntries(Object.entries(sv.longHauledBy).map(([k,v])=>[k,v?.hub.id])))); }
});
