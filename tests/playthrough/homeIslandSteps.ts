// Steps of the scripted player's plan on the home island before the sea:
// producers and cottages round the depot, the first stretch of the loop with
// a station at each end, a train, a road that brings a far producer within
// the carts' reach, and the rest of the loop. Buildings never go on the
// tiles the player keeps clear for track.

import type { TileCoordinate } from '../../src/simulation';
import { homeDepot, type PlaceRole, type PlayerNotes, type StationRole } from './playerNotes';
import { buildStep, commandStep } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { loopTile, surveyHomeLoop } from './railwayPlanning';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { cottageSitesFor, isBeyondCartReach, isInCartReach, isOnOrNextToAny, nearestFirst, straightDistanceTiles } from './siteFinding';
import { layTrackStep, placeStationStep, roadToNearestHubStep, waitForWorksOn } from './transportSteps';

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

/** A producer in the depot's cart reach, nearest the depot. */
export function buildInDepotReach(notes: PlayerNotes, kind: 'lumberCamp' | 'farm' | 'quarry', role: PlaceRole): PlayerStep {
  return buildStep(`build a ${kind} in the depot's cart reach`, {
    kind,
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      return nearestFirst(
        clearOf(notes, sites).filter((site) => isInCartReach(game, depot, site)),
        depot,
      );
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

export function layFirstStretch(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay the first stretch of the loop, from beside the depot to a station some way round', () => notes.requireLoop().firstStretch, notes);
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

// Road inland

/**
 * A producer the carts cannot reach yet, a little beyond every hub's reach
 * but near enough for a road to bring it in.
 */
export function buildProducerForARoad(notes: PlayerNotes): PlayerStep {
  return buildStep('build a lumber camp beyond the carts\' reach, where a road could bring it in', {
    kind: 'lumberCamp',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      const hubs = [depot.tile, ...stationTiles(game)];
      return nearestFirst(
        clearOf(notes, sites).filter(
          (site) => hubs.every((hub) => isBeyondCartReach(game, hub, site)) && straightDistanceTiles(site, depot) <= 14 && !isOnOrNextToAny(site, [...notes.keptClearTiles()]),
        ),
        depot,
      );
    },
    remember: notes.remember('roadProducer'),
  });
}

export function layRoadToRoadProducer(notes: PlayerNotes): PlayerStep {
  return roadToNearestHubStep('lay the road the game suggests from the far lumber camp to the nearest hub', notes, 'roadProducer');
}

// Close the loop

export function layClosingStretch(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay the rest of the loop, closing it', () => notes.requireLoop().closingStretch, notes);
}

export function waitForTrackWorks(notes: PlayerNotes, description: string): PlayerStep {
  return waitForWorksOn(description, notes);
}

function stationTiles(game: PlaythroughGame): TileCoordinate[] {
  return Object.values(game.state.railways[game.homeIsland().id]?.stations ?? {}).map((station) => station.tile);
}
