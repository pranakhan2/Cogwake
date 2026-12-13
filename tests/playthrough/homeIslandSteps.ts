// Steps of the scripted player's plan on the home island before the sea:
// producers and cottages round the depot, the loop of track with its two
// stations, and the first train (laterHomeSteps has the rest).
// Buildings never go on the tiles the player keeps clear for track.

import { gameData } from '../../src/game-data';
import { soundLandFirst } from '../../src/interface/guidance/buildingSites';
import { planDrawnStretch, type TileCoordinate } from '../../src/simulation';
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
 * has none (the survey saw none, or the loop now takes the land) the step is
 * passed over and the distant station gets the quarry instead.
 */
export function buildQuarryInDepotReachIfAny(notes: PlayerNotes): PlayerStep {
  const build = buildInDepotReach(notes, 'quarry', 'quarry');
  const hasASite = (game: PlaythroughGame) => clearOf(notes, game.sitesFor('quarry', game.homeIsland())).some((site) => isInCartReach(game, homeDepot(game), site));
  return {
    description: build.description,
    attempt: (game) => (notes.loop?.distantProducerKinds.includes('lumberCamp') === false || !hasASite(game) ? done : build.attempt(game)),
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

/** The player draws the whole loop in one drag, ending where it began, so it wakes once built. */
function drawnAllTheWayRound(ring: readonly TileCoordinate[]): TileCoordinate[] {
  const first = ring[0];
  return first === undefined ? [] : [...ring, first];
}

export function layTheLoop(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay the loop round the island, past the depot and the distant station', (game) => planDrawnStretch(game.state, gameData, drawnAllTheWayRound(notes.requireLoop().tiles)), notes);
}

export function placePlannedStation(notes: PlayerNotes, role: StationRole): PlayerStep {
  return placeStationStep(`put a station on the planned ${role} tile`, notes, role);
}

// Iron horse

/**
 * Beyond the depot's reach but in the distant station's, so the train has
 * goods to carry: a quarry while the island has none, otherwise whichever
 * of the kinds the survey allowed has more sites there.
 */
export function buildDistantProducer(notes: PlayerNotes): PlayerStep {
  const kindFor = (game: PlaythroughGame) => {
    const hasAQuarry = game.buildingsOf('quarry', game.homeIsland()).length > 0;
    const kinds: readonly ('lumberCamp' | 'quarry')[] = hasAQuarry ? (notes.loop?.distantProducerKinds ?? ['lumberCamp']) : ['quarry', 'lumberCamp'];
    const siteCount = (kind: 'lumberCamp' | 'quarry') => (kinds.includes(kind) ? distantSites(game, notes, kind).length : -1);
    if (!hasAQuarry && siteCount('quarry') > 0) {
      return 'quarry' as const;
    }
    return siteCount('lumberCamp') >= siteCount('quarry') ? ('lumberCamp' as const) : ('quarry' as const);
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
    sitesBestFirst: (game) => distantSites(game, notes, kind),
    remember: notes.remember('distantProducer'),
  });
}

/** Sites for the kind in the distant station's cart reach and beyond the depot's, nearest the station first. */
function distantSites(game: PlaythroughGame, notes: PlayerNotes, kind: 'lumberCamp' | 'quarry'): TileCoordinate[] {
  const station = notes.station(game, 'distantStation');
  if (station === null) {
    return [];
  }
  const depot = homeDepot(game);
  const sites = clearOf(notes, game.sitesFor(kind, game.homeIsland()));
  return nearestFirst(sites.filter((site) => isInCartReach(game, station.tile, site) && isBeyondCartReach(game, depot, site)), station.tile);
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
