// Steps of the second plan once the sea route is open: the player keeps the
// ore on the iron island. A depot beside the ore collects it, a smelter
// beside the depot pours the iron, and a short railway carries the food and
// wood the ship brings from the harbour to the depot.

import { type Building, chebyshevDistanceTiles, type TileCoordinate } from '../../src/simulation';
import type { PlaceRole, PlayerNotes } from './playerNotes';
import { buildStep, commandStep } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { isInsideReachOf, isOnOrNextToAny, isShortWalk, nearestFirst, wouldServe } from './siteFinding';

/** Room for the mine, the smelter and a station around the depot. */
const depotDistanceFromOreTiles = 2;

/** Ore the harbour cannot reach, so the depot and railway have work to do; any ore if the harbour reaches it all. */
export function buildIronDepotBesideOre(notes: PlayerNotes): PlayerStep {
  return buildStep('build a depot on the iron island beside the ore beyond the harbour', {
    kind: 'depot',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'ironHarbour');
      const oreTiles = game.tilesOfTerrain(game.ironIsland(), 'ironOreDeposit');
      const oreBeyondHarbour = oreTiles.filter((ore) => !isInsideReachOf(harbour, ore));
      const targetOre = nearestFirst(oreBeyondHarbour.length > 0 ? oreBeyondHarbour : oreTiles, harbour)[0];
      if (targetOre === undefined) {
        return [];
      }
      return nearestFirst(
        sites.filter((site) => chebyshevDistanceTiles(site, targetOre) <= depotDistanceFromOreTiles),
        targetOre,
      );
    },
    remember: notes.remember('ironDepot'),
  });
}

export function buildIronMineBesideIronDepot(notes: PlayerNotes): PlayerStep {
  return buildStep('build an iron mine on the ore beside the iron depot', {
    kind: 'ironMine',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = notes.get(game, 'ironDepot');
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(depot, site)),
        depot,
      );
    },
    remember: notes.remember('ironMine'),
  });
}

/** Cottages near the depot eat from it; the railway keeps it stocked with food. */
export function buildCottageBesideIronDepot(notes: PlayerNotes, role: PlaceRole): PlayerStep {
  return buildStep('build a cottage a short walk from the iron depot and the mine', {
    kind: 'cottage',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = notes.get(game, 'ironDepot');
      const mine = notes.find(game, 'ironMine');
      return nearestFirst(
        sites.filter(
          (site) =>
            isShortWalk(site, depot) &&
            (mine === null || isShortWalk(site, mine)) &&
            !isOnOrNextToAny(site, [depot.tile]),
        ),
        depot,
      );
    },
    remember: notes.remember(role),
  });
}

/**
 * Paid for from the iron island's own storage, which the ship has filled.
 * Best where its reach takes in no other storehouse, so goods are put down
 * where they are meant to go.
 */
export function buildIronStationServing(notes: PlayerNotes, servedRole: PlaceRole, role: PlaceRole): PlayerStep {
  return buildStep(`build a station on the iron island beside the ${servedRole}`, {
    kind: 'station',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const served = notes.get(game, servedRole);
      const serving = nearestFirst(
        sites.filter((site) => wouldServe('station', site, served.tile)),
        served,
      );
      return [
        ...serving.filter((site) => servesOnly(game, site, served)),
        ...serving.filter((site) => !servesOnly(game, site, served)),
      ];
    },
    remember: notes.remember(role),
  });
}

export function layIronIslandRailway(notes: PlayerNotes): PlayerStep {
  return commandStep('lay a railway from the iron harbour station to the iron depot station', (game) => {
    const result = game.simulation.submit({
      kind: 'connectStations',
      fromStationId: notes.get(game, 'ironHarbourStation').id,
      toStationId: notes.get(game, 'ironDepotStation').id,
    });
    return result.succeeded ? done : waitingOn(`a railway to be accepted (refused: ${result.refusal.reason})`);
  });
}

/** Inside the depot's reach for ore and iron, and the station's, so the train brings it wood. */
export function buildSmelterBesideIronDepot(notes: PlayerNotes): PlayerStep {
  return buildStep('build a smelter beside the iron depot and its station', {
    kind: 'smelter',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = notes.get(game, 'ironDepot');
      const station = notes.get(game, 'ironDepotStation');
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(depot, site) && isInsideReachOf(station, site)),
        depot,
      );
    },
    remember: notes.remember('smelter'),
  });
}

/** The station's reach takes in no storehouse but the one it is meant for. */
function servesOnly(game: PlaythroughGame, site: TileCoordinate, storehouse: Building): boolean {
  const island = game.ironIsland();
  const otherStorehouses = [...game.buildingsOf('depot', island), ...game.buildingsOf('harbour', island)].filter(
    (other) => other.id !== storehouse.id,
  );
  return otherStorehouses.every((other) => !wouldServe('station', site, other.tile));
}
