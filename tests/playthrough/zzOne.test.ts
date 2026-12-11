import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { whatHoldsSettlersBack, workWaitingForHands } from '../../src/simulation/population/settlementSystem';
import { secondsTo, travelGridOf, travelReachFrom } from '../../src/simulation';
import { allTrackTiles, cartServiceOf, cartViewOf, islandStorageTotals, stationsAhead, mainLineHolds, wagonCountsOf, describeLayout } from '../../src/simulation';
import { branchSuitsTrain } from '../../src/simulation/railway/routeChoice';
import { PlaythroughGame } from './playthroughGame';
import { playThrough } from './scriptedPlayer';
import { describeTimeline } from './timelineReport';
import { shipOreHomePlan } from './verticalSlicePlans';

it('one seed', () => {
  const seed = Number(process.env.SEED ?? 1);
  const every = Number(process.env.EVERY ?? 60);
  const timeline = playThrough(new PlaythroughGame(seed), shipOreHomePlan(), {
    timeLimitSeconds: Number(process.env.LIMIT ?? 3600),
    afterEachSecond: (game) => {
      const rw = game.state.railways[game.homeIsland().id];
      if (game.elapsedSeconds > 950 && game.elapsedSeconds < 1100 && rw) {
        for (const t of Object.values(rw.trains)) {
          const f = t.trail.tiles[0];
          if (f && Math.abs(f.column - 26) + Math.abs(f.row - 22) <= 2) console.log('NEAR', game.elapsedSeconds, JSON.stringify(t.trail.tiles.slice(0, 3)), JSON.stringify(t.activity), t.holdReason, JSON.stringify(t.branchTrip), rw.mainLineDirection, JSON.stringify(rw.mainLine.tiles.slice(0,1)));
        }
      }
      if (game.elapsedSeconds === 1300) {
        const iron = game.ironIsland();
        const hb = Object.values(game.state.buildings).filter((b) => b.kind === 'harbour' || (b.kind === 'cottage' && game.state.map.tiles[b.tile.row * game.state.map.widthTiles + b.tile.column]?.islandId === iron.id));
        for (const b of hb) console.log('B', b.kind, JSON.stringify(b.tile));
        for (const ore of game.tilesOfTerrain(iron, 'ironOreDeposit')) {
          console.log('ORE', JSON.stringify(ore), hb.map((b) => `${b.kind}: walk=${game.walkingSeconds(b.tile, ore)} cart=${game.cartSeconds(b.tile, ore)}`).join(' ; '));
        }
      }
      if (game.elapsedSeconds === Number(process.env.AT ?? 300)) {
        for (const b of Object.values(game.state.buildings).filter((x) => x.kind === (process.env.KIND ?? 'quarry'))) {
          const rwy = game.state.railways[game.homeIsland().id]!;
          const trackKeys = new Set(allTrackTiles(rwy).map((t) => `${t.tile.column},${t.tile.row}`));
          for (let r = b.tile.row - 4; r <= b.tile.row + 4; r++) {
            let line = '';
            for (let c = b.tile.column - 6; c <= b.tile.column + 6; c++) {
              const t = game.state.map.tiles[r * game.state.map.widthTiles + c];
              const h = game.state.heights.levels[r * game.state.heights.widthTiles + c];
              line += (trackKeys.has(`${c},${r}`) ? '#' : t?.buildingId ? (game.state.buildings[t.buildingId]?.kind[0] ?? '?') : t?.terrain === 'ocean' ? '~' : t?.terrain[0]) + String(h) + ' ';
            }
            console.log('GRID', r, line);
          }
          const grid = travelGridOf(game.state, gameData, game.homeIsland().id);
          const reach = travelReachFrom(grid, b.tile, gameData.roads.carts.pace, 20);
          for (let r = b.tile.row - 3; r <= b.tile.row + 3; r++) {
            let line = '';
            for (let c = b.tile.column - 3; c <= b.tile.column + 6; c++) {
              const sec = secondsTo(reach, { column: c, row: r });
              const i = r * grid.widthTiles + c;
              line += `${grid.cells[i]?.[0]}${grid.levels[i]}${grid.isTrack[i] ? 'T' : ' '}:${sec === null ? '--' : sec.toFixed(0).padStart(2)} `;
            }
            console.log('REACH', r, line);
          }
          const mt = game.state.map.tiles[23 * game.state.map.widthTiles + 21];
          console.log('AT2123', JSON.stringify(mt), grid.cells[23 * grid.widthTiles + 21], JSON.stringify(Object.values(game.state.railways[game.homeIsland().id]!.stations).map((x) => x.tile)));
          for (const o of Object.values(game.state.buildings)) console.log('WALK', b.id, '->', o.id, o.kind, JSON.stringify(o.tile), game.walkingSeconds(b.tile, o.tile));
          console.log('QSVC', JSON.stringify(cartServiceOf(game.state, gameData, b.id)), JSON.stringify(b.tile));
          const v = cartViewOf(game.state, gameData);
          console.log('HUBS', JSON.stringify(v.hubs.map((h) => [h.id, h.role, h.hasTrainService, JSON.stringify(h.tile), v.tripSeconds(h, v.placeById.get(b.id)!)])));
        }
      }
      if (game.elapsedSeconds % every !== 0) return;
      const s = game.state;
      const railway = s.railways[game.homeIsland().id];
      const trains = Object.values(railway?.trains ?? {}).map((t) => `${JSON.stringify(t.activity)} hold=${t.holdReason} trip=${JSON.stringify(t.branchTrip)} front=${JSON.stringify(t.trail.tiles[0])} ahead=${railway ? JSON.stringify(stationsAhead(railway, t.id, gameData.railway).map((c) => c.stationId)) : ''} branches=${JSON.stringify(Object.values(railway?.branches ?? {}).map((b) => [b.tiles.length, JSON.stringify(b.junctionTile), JSON.stringify(b.tiles.map((x)=>x.tile)), railway ? branchSuitsTrain(describeLayout(railway), b, (t.wagons.length+1)*0.86, t.overrides.skippedStationIds) : null]))} holds=${railway ? mainLineHolds(railway, wagonCountsOf(railway), gameData.railway) : null} main=${railway?.mainLine.tiles.length} ov=${JSON.stringify(t.overrides)} stationsAt=${JSON.stringify(Object.values(railway?.stations ?? {}).map((x) => x.tile))} cargo=${JSON.stringify(t.cargo)} pax=${t.passengerWorkerIds.length}`);
      const stations = Object.values(railway?.stations ?? {}).map((st) => `${st.id}:${JSON.stringify(st.storage)}`);
      const buildings = Object.values(s.buildings).map((b) => `${b.id}:${b.kind}${b.construction ? '(site)' : ''}[${b.assignedWorkerIds.length}]${JSON.stringify(b.storage)}`);
      console.log(`t=${game.elapsedSeconds} milestone=${game.currentMilestoneId()} stats=${JSON.stringify(s.statistics)} store=${JSON.stringify(islandStorageTotals(s, gameData, game.homeIsland().id))}`);
      console.log('  trains', trains.join(' | '));
      console.log('  stations', stations.join(' | '));
      console.log('  buildings', buildings.join(' '));
      console.log('  ships', Object.values(s.seaRoutes).map((r) => `${JSON.stringify(r.manifests)} ship=${JSON.stringify({d: r.ship.distanceAlongPathTiles, dir: r.ship.travelDirection, docked: r.ship.dockedAt, cargo: r.ship.cargo})} path=${r.waterPath.length}`).join(' | '));
      console.log('  hold', whatHoldsSettlersBack(s, gameData, game.homeIsland().id), workWaitingForHands(s, gameData, game.homeIsland().id));
      console.log('  workers', Object.values(s.workers).map((w) => `${w.homeId}>${w.activity.kind}>${w.workplaceId}`).join(' '));
      console.log('  works', Object.values(s.works).map((w) => `${w.kind}:${w.remainingSteps.length} crew=${w.builderWorkerIds.length}`).join(' '), 'roads', Object.keys(s.roads.tilesByKey).length, 'workers', Object.keys(s.workers).length, 'carts', Object.keys(s.carts.carts).length);
    },
  });
  console.log(describeTimeline(timeline));
}, 600_000);
