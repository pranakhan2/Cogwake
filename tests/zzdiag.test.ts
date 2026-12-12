// Scratch diagnosis (deleted before handing back).
import { it } from 'vitest';
import { PlaythroughGame } from './playthrough/playthroughGame';
import { playThrough } from './playthrough/scriptedPlayer';
import { shipOreHomePlan } from './playthrough/verticalSlicePlans';
import { describeTimeline } from './playthrough/timelineReport';
import { gameData } from '../src/game-data';
import { cartPlacesOf, placesServedByHub, suggestRoadFor } from '../src/simulation';

const seed = Number(import.meta.env.DIAG_SEED ?? 4);
const at = Number(import.meta.env.DIAG_AT ?? 1800);

it('diag', () => {
  const game = new PlaythroughGame(seed);
  const timeline = playThrough(game, shipOreHomePlan(), { timeLimitSeconds: at });
  const s = game.state;
  const out: string[] = [describeTimeline(timeline)];
  for (const b of Object.values(s.buildings)) {
    out.push(`B ${b.id} ${b.kind} ${b.islandId} (${b.tile.column},${b.tile.row}) built=${b.construction === null} store=${JSON.stringify(b.storage)} w=${b.assignedWorkerIds.length} prod=${JSON.stringify(b.production)}`);
  }
  for (const r of Object.values(s.railways)) {
    for (const st of Object.values(r.stations)) out.push(`S ${st.id} (${st.tile.column},${st.tile.row}) ${JSON.stringify(st.storage)}`);
    for (const t of Object.values(r.trains)) out.push(`T ${t.id} wagons=${JSON.stringify(t.wagons)} cargo=${JSON.stringify(t.cargo)} activity=${JSON.stringify(t.activity).slice(0, 200)}`);
  }
  for (const c of Object.values(s.carts.carts)) out.push(`C ${JSON.stringify(c).slice(0, 300)}`);
  for (const sr of Object.values(s.seaRoutes)) out.push(`R ${JSON.stringify(sr).slice(0, 600)}`);
  const ws = Object.values(s.workers);
  out.push(`workers ${ws.length}: ` + JSON.stringify(ws.reduce<Record<string, number>>((m, w) => { const k = `${w.islandId}:${w.workplaceId === null ? 'jobless' : 'job'}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})));
  for (const w of Object.values(s.works)) out.push(`W ${JSON.stringify(w).slice(0, 400)}`);
  out.push(`P ${JSON.stringify(s.progression)} stats=${JSON.stringify(s.statistics)}`);
  for (const r of Object.values(s.railways)) out.push(`L ${JSON.stringify(r.mainLine).slice(0, 300)}`);
  for (const p of cartPlacesOf(s, gameData)) {
    if (p.role === 'storehouse' || p.role === 'station') {
      out.push(`H ${p.id} ${p.role} (${p.tile.column},${p.tile.row}) wants=${JSON.stringify(p.wants)} train=${p.hasTrainService} serves=${placesServedByHub(s, gameData, p.id).map((e) => `${e.place.id}:${e.tripSeconds.toFixed(1)}`).join(' ')}`);
    }
  }
  const sug = import.meta.env.DIAG_SUG;
  if (sug !== undefined) out.push(`G ${JSON.stringify(suggestRoadFor(s, gameData, sug))}`);
  if (import.meta.env.DIAG_MAP !== undefined) {
    for (let row = 0; row < s.map.heightTiles; row += 1) {
      let line = '';
      for (let column = 0; column < s.map.widthTiles; column += 1) {
        const t = s.map.tiles[row * s.map.widthTiles + column];
        const key = `${column},${row}`;
        const road = s.roads.tilesByKey[key] !== undefined;
        const track = Object.values(s.railways).some((r) => r.mainLine.tiles.some((x) => x.tile.column === column && x.tile.row === row) || Object.values(r.branches).some((b) => b.tiles.some((x) => x.tile.column === column && x.tile.row === row)));
        const lvl = s.heights.levels[row * s.heights.widthTiles + column] ?? 0;
        line += t === undefined || t.terrain === 'ocean' ? '~' : t.buildingId !== null ? 'B' : track ? '#' : road ? '=' : String(lvl);
      }
      out.push(`M ${String(row).padStart(2)} ${line}`);
    }
  }
  console.log(out.join('\n'));
}, 600000);
