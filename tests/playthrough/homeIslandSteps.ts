// Steps of the scripted player's plan on the home island before the sea:
// producers and cottages round the depot, the loop of track with its two
// stations, and the first train (laterHomeSteps has the rest).
// Buildings never go on the tiles the player keeps clear for track.

import { gameData } from '../../src/game-data';
import { soundLandFirst } from '../../src/interface/guidance/buildingSites';
import { planDrawnCircuit, type TileCoordinate } from '../../src/simulation';
import { homeDepot, type PlaceRole, type PlayerNotes, type StationRole } from './playerNotes';
import { buildStep, commandStep } from './playerSteps';

import type { PlaythroughGame } from './playthroughGame';
import { loopTile, surveyHomeLoop } from './railwayPlanning';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { cottageSitesFor, isBeyondCartReach, isInCartReach, nearestFirst } from './siteFinding';
import { layTrackStep, placeStationStep } from './transportSteps';

/** Sites the player would build on: not on tiles kept clear for track. */
export function clearOf(notes: PlayerNotes, sites: readonly TileCoordinate[]): TileCoordinate[] {
  return sites.filter((site) => !notes.isKeptClear(site));
}

export function surveyTheLoop(notes: PlayerNotes): PlayerStep {
  return commandStep('survey a loop round the home island past the depot and each kind of land', (game) => {
    const plan = surveyHomeLoop(game);
    if (plan === null) {
      return waitingOn('a loop to be found');
    }
    notes.loop = plan;
    notes.keepClear(plan.tiles);
    notes.rememberStation('depotStation', loopTile(plan, plan.depotStationIndex));
    notes.rememberStation('distantStation', loopTile(plan, plan.distantStationIndex));
    game.plannedStationTiles.push(loopTile(plan, plan.depotStationIndex), loopTile(plan, plan.distantStationIndex));
    return done;
  });
}

/**
 * A quarry in the depot's cart reach if the land has a site there; where it
 * has none the survey chose a distant station for a quarry instead, and this
 * step is passed over.
 */
export function buildQuarryInDepotReachIfAny(notes: PlayerNotes): PlayerStep {
  const build = buildInDepotReach(notes, 'quarry', 'quarry');
  return {
    description: build.description,
    attempt: (game) => (notes.loop !== null && !notes.loop.distantProducerKinds.includes('lumberCamp') ? done : build.attempt(game)),
  };
}

/** A producer in the depot's cart reach, nearest the depot among the sites with land enough to work. */
export function buildInDepotReach(notes: PlayerNotes, kind: 'lumberCamp' | 'farm' | 'quarry', role: PlaceRole): PlayerStep {
  return buildStep(`build a ${kind} in the depot's cart reach`, {
    kind,
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      const nearest = nearestFirst(
        clearOf(notes, sites).filter((site) => isInCartReach(game, depot, site)),
        depot,
      );
      return soundLandFirst(game.state, gameData, kind, depot.islandId, nearest);
    },
    remember: notes.remember(role),
  });
}

/** A cottage a short walk from food (the depot, say) and from the workplace it is for (see cottageSitesFor). */
export function buildCottageNear(notes: PlayerNotes, role: PlaceRole, workplaceRole: PlaceRole, foodFrom: (game: PlaythroughGame) => TileCoordinate): PlayerStep {
  return buildStep(`build a cottage a short walk from the ${workplaceRole} and from food`, {
    kind: 'cottage',
    island: (game) => game.islandWithId(notes.get(game, workplaceRole).islandId),
    sitesBestFirst: (game, sites) => {
      const workplace = notes.get(game, workplaceRole);
      const food = foodFrom(game);
      return cottageSitesFor(game, clearOf(notes, sites), workplace, food);
    },
    remember: notes.remember(role),
  });
}

export function depotTile(game: PlaythroughGame): TileCoordinate {
  return homeDepot(game).tile;
}

// First line

export function layTheLoop(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay the loop round the island, past the depot and the distant station', (game) => planDrawnCircuit(game.state, gameData, notes.requireLoop().tiles), notes);
}

export function placePlannedStation(notes: PlayerNotes, role: StationRole): PlayerStep {
  return placeStationStep(`put a station on the planned ${role} tile`, notes, role);
}

// Iron horse

/** Beyond the depot's reach but in the distant station's, so the train has goods to carry. */
export function buildDistantProducer(notes: PlayerNotes): PlayerStep {
  const kindFor = (game: PlaythroughGame) => {
    const station = notes.station(game, 'distantStation');
    if (station === null) {
      return 'lumberCamp' as const;
    }
    const kinds = notes.loop?.distantProducerKinds ?? ['lumberCamp'];
    const nearSites = (kind: 'lumberCamp' | 'quarry') =>
      kinds.includes(kind) ? game.sitesFor(kind, game.homeIsland()).filter((site) => isInCartReach(game, station.tile, site)).length : -1;
    return nearSites('lumberCamp') >= nearSites('quarry') ? ('lumberCamp' as const) : ('quarry' as const);
  };
  const steps = {
    lumberCamp: distantProducerOfKind(notes, 'lumberCamp'),
    quarry: distantProducerOfKind(notes, 'quarry'),
  };
  return {
    description: 'build a lumber camp or quarry beside the distant station, beyond the depot\'s reach',
    attempt: (game) => steps[kindFor(game)].attempt(game),
  };
}

function distantProducerOfKind(notes: PlayerNotes, kind: 'lumberCamp' | 'quarry'): PlayerStep {
  return buildStep(`build a ${kind} beside the distant station`, {
    kind,
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const station = notes.station(game, 'distantStation');
      const depot = homeDepot(game);
      if (station === null) {
        return [];
      }
      return nearestFirst(
        clearOf(notes, sites).filter((site) => isInCartReach(game, station.tile, site) && isBeyondCartReach(game, depot, site)),
        station.tile,
      );
    },
    remember: notes.remember('distantProducer'),
  });
}

export function buyTheFirstTrain(notes: PlayerNotes): PlayerStep {
  return commandStep('buy a train with a goods wagon and a passenger carriage', (game) => {
    const station = notes.station(game, 'depotStation');
    const result = game.buyTrain(game.homeIsland(), ['goodsWagon', 'passengerCarriage'], station?.tile ?? null);
    if (result.succeeded) {
      return done;
    }
    return result.refusal.reason === 'cannotAfford'
      ? waitingOn(`${Object.keys(result.refusal.missingResources).join(', ')} to buy a train`)
      : waitingOn(`a train to be accepted (refused: ${result.refusal.reason})`);
  });
}
