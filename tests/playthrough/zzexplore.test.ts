import { test } from 'vitest';
import { gameData } from '../../src/game-data';
import { createNewGame, findPlacementRefusal, chebyshevDistanceTiles } from '../../src/simulation';
test('x', () => {
  const ds: number[] = [];
  for (let seed=1; seed<=100; seed++) {
    const s = createNewGame(seed); s.progression.completedMilestoneIds = gameData.milestones.map(m=>m.id);
    const depot = Object.values(s.buildings)[0]!;
    let best = 99;
    for (let r=0;r<s.map.heightTiles;r++) for (let c=0;c<s.map.widthTiles;c++) {
      const t = s.map.tiles[r*s.map.widthTiles+c]!; if (t.islandId !== 'island-home') continue;
      const ref = findPlacementRefusal(s, gameData, 'harbour', {column:c,row:r});
      if (ref === null || ref.reason === 'cannotAfford') best = Math.min(best, chebyshevDistanceTiles(depot.tile, {column:c,row:r}));
    }
    ds.push(best);
  }
  ds.sort((a,b)=>a-b); console.log(ds.join(' '));
});
