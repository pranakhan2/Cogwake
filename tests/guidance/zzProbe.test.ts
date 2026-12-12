import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { suggestRoadFor, suggestRoad, cartViewOf, roadGroundOf, secondsThroughDoors, secondsTo, travelGridOf, travelReachFrom, withPlaceAt, allTrackTiles, cartServiceOf, hasRoad } from '../../src/simulation';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import { isInCartReach } from '../../src/interface/guidance/travelReach';
import { heightLevelAt } from '../../src/simulation/terrain/heightField';
import { acceptableSites } from '../../src/interface/guidance/buildingSites';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { plannedLoopTiles, plannedStationTiles, roadGroundKeepingClear, isRoadKeepingClear } from '../../src/interface/guidance/keptClear';
import { isBeyondCartReach } from '../../src/interface/guidance/travelReach';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from './guidedPlayer';
import { wrongStarts } from './wrongStarts';

it('probe', () => {
  const out: string[] = [];
  const game = new PlaythroughGame(Number(process.env.SEED ?? 1));
  wrongStarts.find((start) => start.name.includes(process.env.START ?? 'simply'))!.play(game);
  followTheGoalCard(game, Number(process.env.UNTIL ?? 60));
  const state = game.state;
  out.push(JSON.stringify(adviseOnCurrentGoal(state, gameData)));
  const track = new Set(Object.values(state.railways).flatMap((railway) => allTrackTiles(railway)).map(({ tile }) => `${tile.column},${tile.row}`));
  const buildingAt = new Map(Object.values(state.buildings).map((b) => [`${b.tile.column},${b.tile.row}`, b.kind[0]!.toUpperCase()]));
  const stationAt = new Set(Object.values(state.railways).flatMap((railway) => Object.values(railway.stations)).map((s) => `${s.tile.column},${s.tile.row}`));
  const worksAt = new Set(Object.values(state.works).flatMap((w) => w.remainingSteps.flatMap((step) => step.tiles)).map((t) => `${t.column},${t.row}`));
  const loopAt = new Set(plannedLoopTiles(state, gameData).map((t) => `${t.column},${t.row}`));
  const stationPlanAt = new Set(plannedStationTiles(state, gameData).map((t) => `${t.column},${t.row}`));
  const [c0, c1, r0, r1] = (process.env.BOX ?? '8,32,14,36').split(',').map(Number) as [number, number, number, number];
  out.push('    ' + Array.from({ length: c1 - c0 + 1 }, (_u, i) => String((c0 + i) % 10)).join(''));
  for (let row = r0; row <= r1; row += 1) {
    let line = String(row).padStart(3) + ' ';
    for (let column = c0; column <= c1; column += 1) {
      const key = `${column},${row}`;
      const tile = state.map.tiles[row * state.map.widthTiles + column];
      line += stationAt.has(key) ? '$' : stationPlanAt.has(key) ? 'S' : buildingAt.get(key) ?? (track.has(key) ? '#' : worksAt.has(key) ? '+' : loopAt.has(key) ? 'o' : hasRoad(state.roads, { column, row }) ? '=' : tile?.islandId === null || tile?.islandId === undefined ? '~' : (tile.terrain[0] ?? '.'));
    }
    out.push(line);
  }
  for (const b of Object.values(state.buildings)) {
    const service = cartServiceOf(state, gameData, b.id);
    out.push(`${b.id} ${b.kind} ${b.tile.column},${b.tile.row} hubs ${JSON.stringify(service?.hubsInReach.map((h) => [h.hub.id, Math.round(h.tripSeconds)]))} store ${JSON.stringify(b.storage)} workers ${b.assignedWorkerIds.length} ${JSON.stringify(b.production ?? null).slice(0, 120)}`);
  }
  for (let row = r0; row <= r1; row += 1) {
    let line = String(row).padStart(3) + ' ';
    for (let column = c0; column <= c1; column += 1) {
      line += String(heightLevelAt(state.heights, { column, row }));
    }
    out.push(line);
  }
  const depot = Object.values(state.buildings).find((b) => b.kind === 'depot')!;
  for (const spec of (process.env.SITES ?? '').split(';').filter((x) => x)) {
    const [c, r] = spec.split(',').map(Number);
    out.push(`site ${spec} inCartReach(depot) ${isInCartReach(state, gameData, depot.tile, { column: c!, row: r! })}`);
  }
  for (const site of acceptableSites(state, gameData, (process.env.KIND ?? 'lumberCamp') as 'lumberCamp', 'island-home')) {
    out.push(`cand ${site.column},${site.row} now ${isInCartReach(state, gameData, depot.tile, site)} planned ${isInCartReach(state, gameData, depot.tile, site, 'asPlanned')}`);
  }
  {
    const grid = travelGridOf(state, gameData, 'island-home');
    const reach = travelReachFrom(withPlaceAt(grid, depot.tile), depot.tile, gameData.roads.carts.pace, 60);
    for (const spec of (process.env.SECS ?? '').split(';').filter((x) => x)) {
      const [c, r] = spec.split(',').map(Number);
      out.push(`secs ${spec} door ${secondsThroughDoors(state.map, grid, reach, gameData.roads.carts.pace, { column: c!, row: r! }, 60)} raw ${secondsTo(reach, { column: c!, row: r! })}`);
    }
  }
  {
    const action = { kind: 'build', buildingKind: 'lumberCamp', islandId: 'island-home', purpose: { kind: 'whereARoadBringsItIn', hubIds: [depot.id] } } as const;
    out.push('road sites ' + JSON.stringify(suggestedSites(state, gameData, action)));
    for (const spec of (process.env.ROADS ?? '').split(';').filter((x) => x)) {
      const [c, r] = spec.split(',').map(Number);
      const site = { column: c!, row: r! };
      const place = { id: 'p', islandId: 'island-home', tile: site, role: 'workplace', storage: {}, capacityPerResource: 10, offers: ['wood'], wants: {}, hasTrainService: false } as const;
      const free = suggestRoad(cartViewOf(state, gameData), roadGroundOf(state), place as never, gameData.roads);
      const fenced = suggestRoad(cartViewOf(state, gameData), roadGroundKeepingClear(state, gameData), place as never, gameData.roads);
      out.push(`road ${spec} free ${JSON.stringify(free && { b: free.bringsIntoRange, t: free.routeTiles.map((x) => x.column + ',' + x.row).join(' ') })} fenced ${JSON.stringify(fenced && { b: fenced.bringsIntoRange, t: fenced.routeTiles.map((x) => x.column + ',' + x.row).join(' '), clear: isRoadKeepingClear(state, gameData, fenced.routeTiles) })} beyond ${isBeyondCartReach(state, gameData, depot.tile, site)}`);
    }
  }
  for (const b of Object.values(state.buildings).filter((x) => x.kind === (process.env.ROADFOR ?? 'none'))) {
    const r = suggestRoadFor(state, gameData, b.id, roadGroundKeepingClear(state, gameData));
    out.push(`roadfor ${b.id} ${b.tile.column},${b.tile.row} ${JSON.stringify(r && { b: r.bringsIntoRange, s: r.shortensTrip, now: r.tripSecondsNow, w: r.tripSecondsWithRoad, t: r.routeTiles.map((x) => x.column + ',' + x.row).join(' '), clear: isRoadKeepingClear(state, gameData, r.routeTiles) })}`);
  }
  if (process.env.HARBOUR) {
    const stations = Object.values(state.railways).flatMap((railway) => Object.values(railway.stations));
    for (const station of stations) {
      const action = { kind: 'build', buildingKind: 'harbour', islandId: 'island-home', purpose: { kind: 'collectedBy', hubIds: [station.id] } } as const;
      out.push(`harbour by ${station.id} ${station.tile.column},${station.tile.row}: ${JSON.stringify(suggestedSites(state, gameData, action).slice(0, 12))}`);
    }
    const sites = acceptableSites({ ...state } as never, { ...gameData, initiallyUnlockedBuildings: [...gameData.initiallyUnlockedBuildings, 'smelter'] }, 'smelter', 'island-home');
    out.push('smelter sites ' + sites.length);
  }
  writeFileSync('/tmp/claude-0/s/395236309079/scratchpad/probe.txt', out.join('\n'));
}, 600000);
