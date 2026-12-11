import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';
import { gameData } from '../../src/game-data';
import { whatHoldsSettlersBack, cottageForNextSettler } from '../../src/simulation';

it('diag', () => {
  const game = new PlaythroughGame(5);
  wrongStarts[2].play(game);
  followTheGoalCard(game, 20 * 60);
  const s = game.state;
  for (const island of Object.values(s.islands)) {
    console.log('island', island.id, 'holdup', whatHoldsSettlersBack(s, gameData, island.id), island.settlerArrivalProgress);
  }
  for (const b of Object.values(s.buildings)) {
    console.log(b.id, b.kind, b.islandId, JSON.stringify(b.storage), b.construction ? 'SITE' : '', b.assignedWorkerIds.length, b.housing ? JSON.stringify(b.housing):'');
  }
  console.log(JSON.stringify(Object.values(s.seaRoutes).map(r=>[r.originHarbourId,r.destinationHarbourId,r.manifests,r.ship.cargo,r.ship.dockedAt])));
  console.log(Object.values(s.workers).length);
});
