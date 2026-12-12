import { test } from 'vitest';
import { createNewGame, islandIdFor, routeRoadFor, routeTrackFor, Simulation, tileAt, type TileCoordinate } from '../../src/simulation';
import { buildDrawingWorld, drawingLandmarks as at } from '../../src/interface/development/previewDrawingWorld';

function draw(state: any, route: TileCoordinate[], marks: Record<string, string> = {}) {
  const keys = new Set(route.map((t) => `${t.column},${t.row}`));
  const lines: string[] = [];
  for (let row = 17; row <= 37; row++) {
    let line = String(row).padStart(3) + ' ';
    for (let column = 5; column <= 32; column++) {
      const key = `${column},${row}`;
      const tile = tileAt(state.map, { column, row });
      const track = Object.values(state.railways).some((r: any) => [...r.mainLine.tiles, ...Object.values(r.branches).flatMap((b: any) => b.tiles)].some((t: any) => t.tile.column === column && t.tile.row === row));
      let ch = !tile ? ' ' : tile.terrain === 'ocean' ? '~' : tile.buildingId ? 'B' : state.roads.tilesByKey[key] ? '=' : track ? '#' : '.';
      if (keys.has(key)) ch = ch === '~' ? 'b' : ch === '=' ? 'X' : ch === '#' ? 'J' : 'o';
      if (marks[key]) ch = marks[key];
      line += ch;
    }
    lines.push(line);
  }
  return lines.join('\n');
}

test('scenarios', () => {
  const simulation = new Simulation(createNewGame(1234));
  buildDrawingWorld(simulation);
  const { state, gameData: data } = simulation;
  console.log('works left', Object.keys(state.works).length, 'main', state.railways[islandIdFor('home')]?.mainLine.tiles.length, 'roads', Object.keys(state.roads.tilesByKey).length);
  console.log(draw(state, []));
  const cases: [string, 'track' | 'road', TileCoordinate, TileCoordinate[], TileCoordinate][] = [
    ['a no through to 19,35', 'track', at.westLineEnd, [], at.openGroundSouthEast],
    ['a no through to 18,36', 'track', at.westLineEnd, [], { column: 18, row: 36 }],
    ['a open ground start', 'track', { column: 14, row: 32 }, [], { column: 20, row: 36 }],
  ];
  for (const [name, kind, from, through, to] of cases) {
    const started = performance.now();
    const route = kind === 'track' ? routeTrackFor(state, data, { from, to, through }) : routeRoadFor(state, data, { from, to, through });
    const plan: any = route.plan;
    console.log(`\n${name}: ${(performance.now() - started).toFixed(1)} ms buildable=${plan.isBuildable} kind=${plan.kind} new=${plan.newTiles.length} stop=${JSON.stringify(route.stop)} bridges=${plan.bridges.length} crossings=${kind === 'road' ? plan.levelCrossings.length : plan.newTiles.filter((t: any) => t.hasLevelCrossing).length} startsFrom=${JSON.stringify(plan.startsFrom)} refusals=${JSON.stringify(plan.refusals.slice(0, 1))}`);
    console.log(draw(state, plan.routeTiles, { [`${from.column},${from.row}`]: 'S', [`${to.column},${to.row}`]: 'T' }));
  }
});
