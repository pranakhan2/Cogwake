// Steps of the scripted player's plan on the home island, from the first
// lumber camp to the sea route that opens the way to the iron island.

import type { TileCoordinate } from '../../src/simulation';
import { homeDepot, isServedByAnyStorehouse, type PlaceRole, type PlayerNotes } from './playerNotes';
import { buildStep, commandStep, stepIf } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import {
  isInsideReachOf,
  isOnOrNextToAny,
  isShortWalk,
  nearestFirst,
  straightDistanceTiles,
  wouldServe,
} from './siteFinding';

// First timber

export function buildLumberCampBesideNearestForestToDepot(notes: PlayerNotes): PlayerStep {
  return buildStep('build a lumber camp beside the nearest forest to the depot', {
    kind: 'lumberCamp',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(depot, site)),
        depot,
      );
    },
    remember: notes.remember('lumberCamp'),
  });
}

export function buildFarmOnNearestFertileSoilToDepot(notes: PlayerNotes): PlayerStep {
  return buildStep('build a farm on the nearest fertile soil to the depot', {
    kind: 'farm',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(depot, site)),
        depot,
      );
    },
    remember: notes.remember('farm'),
  });
}

/**
 * A cottage a short walk from the depot (for food), as near the workplace it
 * is meant for as that allows, but not hard against the depot, where the
 * railway will want room.
 */
export function buildCottageBetween(notes: PlayerNotes, role: PlaceRole, workplaceRole: PlaceRole): PlayerStep {
  return buildStep(`build a cottage a short walk from the depot, towards the ${workplaceRole}`, {
    kind: 'cottage',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      return nearestFirst(
        sites.filter((site) => isShortWalk(site, depot) && !isOnOrNextToAny(site, [depot.tile])),
        notes.get(game, workplaceRole),
      );
    },
    remember: notes.remember(role),
  });
}

// A roof and a meal

/** Wood pays for nearly everything, so a second camp soon pays for itself. */
export function buildAnotherLumberCampInDepotReach(notes: PlayerNotes): PlayerStep {
  return buildStep('build another lumber camp beside a forest in the depot\'s reach', {
    kind: 'lumberCamp',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      const firstCamp = notes.get(game, 'lumberCamp');
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(depot, site) && !isOnOrNextToAny(site, [firstCamp.tile])),
        firstCamp,
      );
    },
    remember: notes.remember('secondLumberCamp'),
  });
}

export function buildQuarryBesideNearestRockToDepot(notes: PlayerNotes): PlayerStep {
  return buildStep('build a quarry beside the nearest rock to the depot', {
    kind: 'quarry',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => nearestFirst(sites, homeDepot(game)),
    remember: notes.remember('quarry'),
  });
}

// Iron horse

/** The quarry is the natural far end of the first railway unless the depot already reaches it. */
export function buildSecondLumberCampBeyondDepotIfQuarryIsInReach(notes: PlayerNotes): PlayerStep {
  const buildSecondLumberCamp = buildStep('build a second lumber camp beside the nearest forest beyond the depot', {
    kind: 'lumberCamp',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      return nearestFirst(
        sites.filter((site) => !isInsideReachOf(depot, site) && straightDistanceTiles(site, depot) >= 8),
        depot,
      );
    },
    remember: notes.remember('distantProducer'),
  });
  return stepIf(
    'choose a producer beyond the depot to lay the first railway to',
    (game) => {
      const quarry = notes.get(game, 'quarry');
      if (!isServedByAnyStorehouse(game, quarry)) {
        notes.remember('distantProducer')(quarry);
        return false;
      }
      return true;
    },
    buildSecondLumberCamp,
  );
}

export function buildStationServingDistantProducer(notes: PlayerNotes): PlayerStep {
  return buildStep('build a station beside the distant producer', {
    kind: 'station',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const producer = notes.get(game, 'distantProducer');
      const depot = homeDepot(game);
      return nearestFirst(
        sites.filter((site) => wouldServe('station', site, producer.tile) && !isInsideReachOf(depot, site)),
        depot,
      );
    },
    remember: notes.remember('distantStation'),
  });
}

export function buildStationBesideDepot(notes: PlayerNotes): PlayerStep {
  return buildStep('build a station beside the depot, on the side facing the distant station', {
    kind: 'station',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(depot, site)),
        notes.get(game, 'distantStation'),
      );
    },
    remember: notes.remember('depotStation'),
  });
}

export function layRailwayFromDistantStationToDepot(notes: PlayerNotes): PlayerStep {
  return commandStep('lay a railway from the distant station to the depot station', (game) => {
    const result = game.simulation.submit({
      kind: 'connectStations',
      fromStationId: notes.get(game, 'distantStation').id,
      toStationId: notes.get(game, 'depotStation').id,
    });
    if (!result.succeeded) {
      return waitingOn(`a railway to be accepted (refused: ${result.refusal.reason})`);
    }
    notes.trainLineId = result.createdId;
    return done;
  });
}

/** The train keeps the distant station stocked with food for cottages a short walk away. */
export function buildCottageForDistantProducer(notes: PlayerNotes): PlayerStep {
  return buildStep('build a cottage a short walk from the distant producer and its station', {
    kind: 'cottage',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const producer = notes.get(game, 'distantProducer');
      const station = notes.get(game, 'distantStation');
      return nearestFirst(
        sites.filter((site) => isShortWalk(site, producer) && isShortWalk(site, station)),
        station,
      );
    },
    remember: notes.remember('workersCottage'),
  });
}

// Set sail

/**
 * More cottages, and soon a second island, eat more than the first farm
 * grows. The farm must stand where a depot or a station collects its food;
 * if no fertile soil is left there, the player makes do with one farm.
 */
export function buildSecondFarmNearDepot(notes: PlayerNotes): PlayerStep {
  const farmSitesThatAreCollected = (game: PlaythroughGame, sites: readonly TileCoordinate[]) => {
    const collectors = [homeDepot(game), ...game.buildingsOf('station', game.homeIsland())];
    return nearestFirst(
      sites.filter((site) => collectors.some((collector) => isInsideReachOf(collector, site))),
      homeDepot(game),
    );
  };
  return stepIf(
    'build a second farm if there is fertile soil where its food would be collected',
    (game) => farmSitesThatAreCollected(game, game.sitesFor('farm', game.homeIsland())).length > 0,
    buildStep('build a second farm on fertile soil near the depot', {
      kind: 'farm',
      island: (game) => game.homeIsland(),
      sitesBestFirst: farmSitesThatAreCollected,
      remember: notes.remember('secondFarm'),
    }),
  );
}

export function buildHomeHarbourFacingIronIsland(notes: PlayerNotes): PlayerStep {
  return buildStep('build a harbour on the home shore facing the iron island', {
    kind: 'harbour',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => nearestFirst(sites, game.ironIsland().centreTile),
    remember: notes.remember('homeHarbour'),
  });
}

/** Paid for from home: harbours are shipped in. Beside ore, so the mine can stand in its reach. */
export function buildIronHarbourNearOre(notes: PlayerNotes): PlayerStep {
  return buildStep('build a harbour on the iron island beside the ore', {
    kind: 'harbour',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const oreTiles = game.tilesOfTerrain(game.ironIsland(), 'ironOreDeposit');
      const homeHarbour = notes.get(game, 'homeHarbour');
      const nearOre = sites.filter((site) => oreTiles.some((ore) => wouldServe('harbour', site, ore)));
      return nearestFirst(nearOre.length > 0 ? nearOre : sites, homeHarbour);
    },
    remember: notes.remember('ironHarbour'),
  });
}

export function openSeaRouteToIronIsland(notes: PlayerNotes): PlayerStep {
  return commandStep('open a sea route from the home harbour to the iron harbour', (game) => {
    const result = game.simulation.submit({
      kind: 'createSeaRoute',
      originHarbourId: notes.get(game, 'homeHarbour').id,
      destinationHarbourId: notes.get(game, 'ironHarbour').id,
    });
    if (!result.succeeded) {
      return waitingOn(`a sea route to be accepted (refused: ${result.refusal.reason})`);
    }
    notes.seaRouteId = result.createdId;
    return done;
  });
}
