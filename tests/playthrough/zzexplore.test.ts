import { test } from 'vitest';
import { createNewGame } from '../../src/simulation';
const letter: Record<string,string> = {ocean:'.',shore:'s',grass:',',forest:'F',rock:'R',fertileSoil:'f',ironOreDeposit:'I'};
test('maps', () => {
  for (const seed of [1,2,3]) {
    const s = createNewGame(seed);
    const lines: string[] = [];
    for (let r=0;r<s.map.heightTiles;r++){ let l=''; for(let c=0;c<s.map.widthTiles;c++){ const t=s.map.tiles[r*s.map.widthTiles+c]!; l+= t.buildingId? 'D' : letter[t.terrain]; } lines.push(l);}
    console.log('seed', seed, '\n'+lines.join('\n'));
  }
});
