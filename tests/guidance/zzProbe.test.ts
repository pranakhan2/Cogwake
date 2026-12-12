import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import { cartServiceOf, cartViewOf, hubsInReach } from '../../src/simulation';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from './guidedPlayer';
import { wrongStarts } from './wrongStarts';
import { adviceWhenFoodRunsShort } from '../../src/interface/guidance/farmingAdvice';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';

it('probe', () => {
  const out: unknown[][] = [];
  const game = new PlaythroughGame(Number(process.env.SEED ?? 1));
  if (process.env.START !== undefined) wrongStarts.find((start) => start.name.includes(process.env.START!))!.play(game);
  followTheGoalCard(game, Number(process.env.UNTIL ?? 800));
  out.push(['advice', JSON.stringify(adviseOnCurrentGoal(game.state, gameData))]);
  out.push(['foodShort', JSON.stringify(adviceWhenFoodRunsShort(game.state, gameData))]);
  const railway = game.state.railways[game.homeIsland().id]!;
  out.push(['loop', railway.mainLine.isLoop, 'tiles', railway.mainLine.tiles.length, 'milestone', game.currentMilestoneId(), JSON.stringify(game.state.progression.currentMilestoneProgress)]);
  for (const train of Object.values(railway.trains)) out.push(['train', train.id, JSON.stringify(train.activity), train.holdReason, JSON.stringify(train.cargo), train.passengerWorkerIds.length, JSON.stringify(train.timeSpent)]);
  for (const station of Object.values(railway.stations)) out.push(['station', station.id, JSON.stringify(station.tile), JSON.stringify(station.storage)]);
  for (const b of Object.values(game.state.buildings)) if (gameData.buildings[b.kind].isStorehouse) out.push([b.kind, b.id, JSON.stringify(b.tile), JSON.stringify(b.storage)]);
  for (const b of Object.values(game.state.buildings)) if (b.production !== null) { const service = cartServiceOf(game.state, gameData, b.id); out.push([b.kind, b.id, JSON.stringify(b.production), JSON.stringify(b.storage), 'workers', b.assignedWorkerIds.length, 'hubs', JSON.stringify(service?.hubsInReach.map((entry) => [entry.hub.id, entry.hub.role, entry.hub.hasTrainService, Math.round(entry.tripSeconds)])), 'collectedBy', JSON.stringify(service?.collectedBy)]); }
  for (const b of Object.values(game.state.buildings)) if (b.housing !== null) out.push(['cottage', b.id, JSON.stringify(b.tile), 'residents', b.housing.residentWorkerIds.length, 'fed', b.housing.residentsAreFed, JSON.stringify(b.storage)]);
  for (const w of Object.values(game.state.workers)) out.push(['worker', w.id, w.workplaceId, JSON.stringify(w.activity).slice(0, 80)]);
  for (const route of Object.values(game.state.seaRoutes)) out.push(['route', JSON.stringify(route).slice(0, 600)]);
  const view = cartViewOf(game.state, gameData);
  for (const place of view.places) if (place.role !== 'other') out.push(['place', place.id, place.role, JSON.stringify(place.tile), 'wants', JSON.stringify(place.wants), 'hubs', JSON.stringify(hubsInReach(view, place).map((entry) => [entry.hub.id, Math.round(entry.tripSeconds)]))]);
  writeFileSync('/tmp/claude-0/s/395236309079/scratchpad/probe.txt', out.map((line) => line.join(' ')).join('\n'));
}, 600000);
