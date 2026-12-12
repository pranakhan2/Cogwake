// Steps of the scripted player's plan from the branch to the end of the
// slice: a branch towards the shore where the home harbour will stand, the
// harbour and a station beside it, a harbour on the iron island, the sea
// route and its manifests, a foothold on the iron island, and a smelter
// beside the home harbour for the ore shipped home.

import { gameData, type BuildingKind, type ResourceKind } from '../../src/game-data';
import { chebyshevDistanceTiles, findPlacementRefusal, type SeaRouteDirection, type TileCoordinate } from '../../src/simulation';
import { clearOf } from './homeIslandSteps';
import type { PlaceRole, PlayerNotes } from './playerNotes';
import { buildStep, commandStep } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { branchDragTowards } from './branchPlanning';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { cottageSitesFor, isInCartReach, isOnOrNextToAny, isShortWalk, nearestFirst, tileKeyOf } from './siteFinding';
import { layTrackStep } from './transportSteps';

/** The branch ends this close to the harbour site, so the station there serves it by cart. */
const branchEndsWithinTilesOfHarbour = 3;
const longestBranchTiles = 24;
/** Ore farther than this from a harbour site is not worth measuring cart times to. */
const oreSearchTiles = 8;
/** A train runs up a branch only if the whole train fits on it: room for a locomotive and a few wagons. */
const shortestBranchTiles = 6;

/** Other shore sites the player tries a tidy branch to before settling for an untidy one. */
const shoreSitesTriedForABranch = 10;

/** Before the harbour is unlocked the player can already see the shore where it would go. */
const dataWithHarbourOpen = { ...gameData, initiallyUnlockedBuildings: [...gameData.initiallyUnlockedBuildings, 'harbour' as BuildingKind] };

// Reach farther

export function chooseHarbourSite(notes: PlayerNotes): PlayerStep {
  return commandStep('pick the stretch of shore nearest the railway for a harbour', (game) => {
    const railway = game.state.railways[game.homeIsland().id];
    if (railway === undefined) {
      return waitingOn('a railway');
    }
    const site = shoreNearestTheLine(game, notes)[0];
    if (site === undefined) {
      return waitingOn('a shore where a harbour could stand');
    }
    notes.harbourSite = site;
    return done;
  });
}

/** Shore tiles where a harbour could stand, nearest the main line first. */
function shoreNearestTheLine(game: PlaythroughGame, notes: PlayerNotes): TileCoordinate[] {
  const mainTiles = (game.state.railways[game.homeIsland().id]?.mainLine.tiles ?? []).map((trackTile) => trackTile.tile);
  const shore = game.tilesOfIsland(game.homeIsland()).filter((tile) => {
    const refusal = findPlacementRefusal(game.state, dataWithHarbourOpen, 'harbour', tile);
    return (refusal === null || refusal.reason === 'cannotAfford') && !notes.isKeptClear(tile);
  });
  const distanceToLine = (tile: TileCoordinate) => Math.min(...mainTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  return [...shore].sort((first, second) => distanceToLine(first) - distanceToLine(second));
}

export function layBranchTowardsHarbour(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay a branch from the loop towards the harbour site', (game) => branchDrag(game, notes), notes);
}

/** Drawn once and kept, so the station planned at its end stays where the branch ends. */
function branchDrag(game: PlaythroughGame, notes: PlayerNotes): readonly TileCoordinate[] {
  const railway = game.state.railways[game.homeIsland().id];
  const site = notes.harbourSite;
  if (notes.branchDrag !== null || railway === undefined || site === null) {
    return notes.branchDrag ?? [];
  }
  // A branch kept apart from the other track, to the chosen shore or another nearby; failing that, any branch to the chosen shore.
  const lengths = { withinTiles: branchEndsWithinTilesOfHarbour, shortestTiles: shortestBranchTiles, longestTiles: longestBranchTiles };
  const apart = { ...lengths, keepsApartFromTrack: true };
  const shores = [site, ...shoreNearestTheLine(game, notes).slice(0, shoreSitesTriedForABranch)];
  const kept = shores
    .map((shore) => ({ shore, drag: branchDragTowards(game, railway, shore, apart, new Set([tileKeyOf(shore)])) }))
    .find((candidate) => candidate.drag !== null) ?? { shore: site, drag: branchDragTowards(game, railway, site, { ...lengths, keepsApartFromTrack: false }, new Set([tileKeyOf(site)])) };
  const drag = kept.drag;
  const end = drag?.[drag.length - 1];
  if (drag === null || end === undefined) {
    return [];
  }
  notes.harbourSite = kept.shore;
  notes.branchDrag = drag;
  notes.rememberStation('harbourStation', end);
  game.plannedStationTiles.push(end);
  notes.keepClear(drag);
  return drag;
}

// Harbour built

export function buildHomeHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build the home harbour on the chosen shore', {
    kind: 'harbour',
    island: (game) => game.homeIsland(),
    // Only where the station at the branch end can send its carts: a harbour hemmed in by track gets nothing.
    // Best by the branch's station; failing that, where any other station's carts reach.
    sitesBestFirst: (game, sites) => {
      const branchStation = notes.plannedStationTile('harbourStation');
      const otherStations = Object.values(game.state.railways[game.homeIsland().id]?.stations ?? {}).map((station) => station.tile);
      const clear = clearOf(notes, sites);
      for (const stationTiles of [branchStation === null ? [] : [branchStation], otherStations]) {
        const served = clear.filter((site) => stationTiles.some((stationTile) => isInCartReach(game, stationTile, site)));
        if (served.length > 0) {
          return notes.harbourSite === null ? served : nearestFirst(served, notes.harbourSite);
        }
      }
      // Failing both, the chosen shore anyway: a road will bring the carts (see chores).
      return notes.harbourSite === null ? clear : nearestFirst(clear, notes.harbourSite);
    },
    remember: notes.remember('homeHarbour'),
  });
}

/** Paid for from home: harbours are shipped in. With the most ore in its carts' reach, so the mine can stand there. */
export function buildIronHarbourNearOre(notes: PlayerNotes): PlayerStep {
  return buildStep('build a harbour on the iron island beside the ore', {
    kind: 'harbour',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const oreTiles = game.tilesOfTerrain(game.ironIsland(), 'ironOreDeposit');
      const oreInReach = (site: TileCoordinate) =>
        oreTiles.filter((ore) => chebyshevDistanceTiles(site, ore) <= oreSearchTiles && isInCartReach(game, site, ore)).length;
      const reachCounts = new Map(sites.map((site) => [tileKeyOf(site), oreInReach(site)]));
      const countOf = (site: TileCoordinate) => reachCounts.get(tileKeyOf(site)) ?? 0;
      const nearOre = nearestFirst(sites.filter((site) => countOf(site) > 0), game.homeIsland().centreTile);
      return nearOre.sort((first, second) => countOf(second) - countOf(first));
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

export function setManifest(notes: PlayerNotes, direction: SeaRouteDirection, resources: ResourceKind[], description: string): PlayerStep {
  return commandStep(description, (game) => {
    if (notes.seaRouteId === null) {
      return waitingOn('a sea route');
    }
    const result = game.simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: notes.seaRouteId, direction, resources });
    return result.succeeded ? done : waitingOn(`a manifest to be accepted (refused: ${result.refusal.reason})`);
  });
}

// Foothold

/** Close to the harbour, for food, and to the ore the mine will stand on. */
export function buildCottageOnIronIsland(notes: PlayerNotes): PlayerStep {
  return buildStep('build a cottage on the iron island a short walk from the harbour and the ore', {
    kind: 'cottage',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'ironHarbour');
      const nearestOre = nearestFirst(game.tilesOfTerrain(game.ironIsland(), 'ironOreDeposit'), harbour)[0];
      return nearestFirst(
        sites.filter(
          (site) => isShortWalk(game, site, harbour) && (nearestOre === undefined || isShortWalk(game, site, nearestOre)) && !isOnOrNextToAny(site, [harbour.tile]),
        ),
        harbour,
      );
    },
    remember: notes.remember('ironCottage'),
  });
}

export function buildIronMineNearIronHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build an iron mine in the iron harbour\'s cart reach, a short walk from the cottage', {
    kind: 'ironMine',
    island: (game) => game.ironIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'ironHarbour');
      const cottage = notes.get(game, 'ironCottage');
      return nearestFirst(
        sites.filter((site) => isShortWalk(game, site, cottage) && isInCartReach(game, harbour, site)),
        harbour,
      );
    },
    remember: notes.remember('ironMine'),
  });
}

// First pour

export function buildSmelterBesideHomeHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build a smelter in the home harbour\'s cart reach, where the ore lands', {
    kind: 'smelter',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'homeHarbour');
      return nearestFirst(
        clearOf(notes, sites).filter((site) => isInCartReach(game, harbour, site)),
        harbour,
      );
    },
    remember: notes.remember('smelter'),
  });
}

export function buildCottageForSmelter(notes: PlayerNotes, role: PlaceRole): PlayerStep {
  return buildStep('build a cottage a short walk from the smelter and the harbour', {
    kind: 'cottage',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const smelter = notes.get(game, 'smelter');
      const harbour = notes.get(game, 'homeHarbour');
      return cottageSitesFor(game, clearOf(notes, sites), smelter, harbour.tile);
    },
    remember: notes.remember(role),
  });
}
