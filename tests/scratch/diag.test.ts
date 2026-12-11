import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { gameData } from '../../src/game-data';
import { buildingsWithinCatchmentOf } from '../../src/interface/queries/catchment';

it('diag', () => {
  const game = new PlaythroughGame(3);
  followTheGoalCard(game, 15 * 60 + 2);
  const s = game.state;
  for (const b of Object.values(s.buildings)) {
    if (['harbour', 'farm', 'depot'].includes(b.kind)) console.log(b.id, b.kind, b.islandId, JSON.stringify(b.tile), JSON.stringify(b.storage), b.construction ? 'SITE' : '');
  }
  const h = Object.values(s.buildings).find((b) => b.kind === 'harbour' && b.islandId === 'island-home');
  if (h) console.log('catchment', buildingsWithinCatchmentOf(s, gameData, h).map((b) => b.id + b.kind));
});
