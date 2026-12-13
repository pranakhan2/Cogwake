import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { BuildingKind, GameData } from '../../src/game-data';
import { chebyshevDistanceTiles, everyTrackTile, findPlacementRefusal, routeCircuitFor, type TileCoordinate } from '../../src/simulation';
import { tilesOfIsland } from '../../src/interface/guidance/buildingSites';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const out = '/tmp/claude-0/s/395236309079/scratchpad/probe/branch.txt';
it.skipIf(process.env.PROBE_BRANCH === undefined)('branch probe', () => {
  writeFileSync(out, '');
  const game = new PlaythroughGame(Number(process.env.PROBE_SEED ?? 5));
  wrongStarts[Number(process.env.PROBE_START ?? 0)]!.play(game);
  while (game.currentMilestoneId() !== 'reachFarther' && game.elapsedSeconds < 3000) followTheGoalCard(game, game.elapsedSeconds + 30);
  appendFileSync(out, `at ${game.elapsedSeconds} goal ${game.currentMilestoneId()}\n`);
  const railway = game.state.railways['island-home']!;
  const trackTiles = everyTrackTile(railway).map((t) => t.tile);
  const withHarbour: GameData = { ...gameData, initiallyUnlockedBuildings: [...gameData.initiallyUnlockedBuildings, 'harbour' as BuildingKind] };
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((t) => chebyshevDistanceTiles(t, tile)));
  const shore = tilesOfIsland(game.state, 'island-home').filter((tile) => {
    const refusal = findPlacementRefusal(game.state, withHarbour, 'harbour', tile);
    return refusal === null || refusal.reason === 'cannotAfford';
  }).sort((a, b) => distanceToTrack(a) - distanceToTrack(b));
  appendFileSync(out, `shore sites ${shore.length}; nearest distances ${shore.slice(0, 10).map(distanceToTrack).join(',')}\n`);
  for (const site of shore.slice(0, 10)) {
    const [from] = [...trackTiles].sort((a, b) => chebyshevDistanceTiles(a, site) - chebyshevDistanceTiles(b, site));
    const { plan } = routeCircuitFor(game.state, gameData, { from: from!, to: site });
    appendFileSync(out, `site ${site.column},${site.row} from ${from!.column},${from!.row} kind ${plan.kind} pieces ${plan.pieces.length} refusals ${plan.refusals.map((r) => r.reason).join(',')} buildable ${plan.isBuildable}\n`);
  }
}, 900000);
