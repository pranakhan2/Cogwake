// Steps of the scripted player's plan once the sea route is open: the
// railway that stocks the home harbour, the ship's manifests, a foothold on
// the iron island, and a smelter beside the home harbour for ore shipped home.

import type { ResourceKind } from '../../src/game-data';
import type { SeaRouteDirection } from '../../src/simulation';
import { homeDepot, type PlayerNotes } from './playerNotes';
import { buildStep, commandStep } from './playerSteps';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { isInsideReachOf, isOnOrNextToAny, isShortWalk, nearestFirst, wouldServe } from './siteFinding';

// Foothold

export function buildStationBesideHomeHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build a station beside the home harbour', {
    kind: 'station',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'homeHarbour');
      const depot = homeDepot(game);
      const servingHarbour = sites.filter((site) => wouldServe('station', site, harbour.tile));
      const servingOnlyHarbour = servingHarbour.filter((site) => !wouldServe('station', site, depot.tile));
      return nearestFirst(servingOnlyHarbour.length > 0 ? servingOnlyHarbour : servingHarbour, harbour);
    },
    remember: notes.remember('harbourStation'),
  });
}

export function extendRailwayToHarbour(notes: PlayerNotes): PlayerStep {
  return commandStep('extend the railway from the depot station to the harbour station', (game) => {
    const result = game.simulation.submit({
      kind: 'connectStations',
      fromStationId: notes.get(game, 'depotStation').id,
      toStationId: notes.get(game, 'harbourStation').id,
    });
    return result.succeeded ? done : waitingOn(`a railway to be accepted (refused: ${result.refusal.reason})`);
  });
}

export function setManifest(
  notes: PlayerNotes,
  direction: SeaRouteDirection,
  resources: ResourceKind[],
  description: string,
): PlayerStep {
  return commandStep(description, (game) => {
    if (notes.seaRouteId === null) {
      return waitingOn('a sea route');
    }
    const result = game.simulation.submit({
      kind: 'setSeaRouteManifest',
      seaRouteId: notes.seaRouteId,
      direction,
      resources,
    });
    return result.succeeded ? done : waitingOn(`a manifest to be accepted (refused: ${result.refusal.reason})`);
  });
}

/** Close to the harbour, for food, and to the ore the mine will stand on. */
export function buildCottageOnIronIsland(notes: PlayerNotes): PlayerStep {
  return buildStep('build a cottage on the iron island beside the harbour', {
    kind: 'cottage',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'ironHarbour');
      const nearestOre = nearestFirst(game.tilesOfTerrain(game.ironIsland(), 'ironOreDeposit'), harbour)[0];
      return nearestFirst(
        sites.filter(
          (site) =>
            isShortWalk(site, harbour) &&
            (nearestOre === undefined || isShortWalk(site, nearestOre)) &&
            !isOnOrNextToAny(site, [harbour.tile]),
        ),
        harbour,
      );
    },
    remember: notes.remember('ironCottage'),
  });
}

export function buildIronMineNearIronHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build an iron mine on the ore nearest the iron harbour', {
    kind: 'ironMine',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'ironHarbour');
      const cottage = notes.get(game, 'ironCottage');
      return nearestFirst(
        sites.filter((site) => isShortWalk(site, cottage)),
        harbour,
      );
    },
    remember: notes.remember('ironMine'),
  });
}

// First pour

export function buildSmelterBesideHomeHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build a smelter beside the home harbour, where the ore lands', {
    kind: 'smelter',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'homeHarbour');
      return nearestFirst(
        sites.filter((site) => isInsideReachOf(harbour, site)),
        harbour,
      );
    },
    remember: notes.remember('smelter'),
  });
}

export function buildCottageForSmelterWorkers(notes: PlayerNotes): PlayerStep {
  return buildStep('build a cottage a short walk from the smelter and the harbour', {
    kind: 'cottage',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const smelter = notes.get(game, 'smelter');
      const harbour = notes.get(game, 'homeHarbour');
      return nearestFirst(
        sites.filter((site) => isShortWalk(site, smelter) && isShortWalk(site, harbour)),
        smelter,
      );
    },
    remember: notes.remember('smelterCottage'),
  });
}
