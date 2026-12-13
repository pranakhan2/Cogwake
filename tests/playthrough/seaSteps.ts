// Steps of the scripted player's plan from the side loop to the end of the
// slice: a side loop towards the shore where the home harbour will stand, the
// harbour and a station beside it, a harbour on the iron island, the sea
// route and its manifests, and a foothold on the iron island. The smelter
// for the ore shipped home is in smelterSteps.

import { gameData, type BuildingKind, type ResourceKind } from '../../src/game-data';
import { chebyshevDistanceTiles, everyTrackTile, findPlacementRefusal, type LoopRailway, type SeaRouteDirection, type StretchPlan, type TileCoordinate } from '../../src/simulation';
import { clearOf } from './homeIslandSteps';
import type { PlayerNotes } from './playerNotes';
import { buildStep, commandStep } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { sideLoopTowards, stationTileNear } from './sideLoopPlanning';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { isInCartReach, isOnOrNextToAny, isShortWalk, nearestFirst, tileKeyOf } from './siteFinding';
import { layTrackStep } from './transportSteps';

/** The side loop comes this close to the harbour site, so the station on it serves the harbour by cart. */
const sideLoopReachTiles = 3;
/** The drag ends this many tiles from the harbour site, nearer first. */
const dragEndsTilesAway = [2, 3];
/** Ore farther than this from a harbour site is not worth measuring cart times to. */
const oreSearchTiles = 8;
/** Other shore sites the player tries a side loop to after the chosen one. */
const shoreSitesTriedForASideLoop = 10;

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
  const railway = game.state.railways[game.homeIsland().id];
  const trackTiles = railway === undefined ? [] : everyTrackTile(railway).map((trackTile) => trackTile.tile);
  const shore = game.tilesOfIsland(game.homeIsland()).filter((tile) => {
    const refusal = findPlacementRefusal(game.state, dataWithHarbourOpen, 'harbour', tile);
    return (refusal === null || refusal.reason === 'cannotAfford') && !notes.isKeptClear(tile);
  });
  const distanceToLine = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  return [...shore].sort((first, second) => distanceToLine(first) - distanceToLine(second));
}

export function laySideLoopTowardsHarbour(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay a side loop from the loop towards the harbour site', (game) => sideLoopToHarbour(game, notes), notes);
}

/** Planned once and kept, so the station planned on it stays where the side loop runs. */
function sideLoopToHarbour(game: PlaythroughGame, notes: PlayerNotes): StretchPlan | null {
  const railway = game.state.railways[game.homeIsland().id];
  const site = notes.harbourSite;
  if (notes.sideLoop !== null || railway === undefined || site === null) {
    return notes.sideLoop;
  }
  // To the chosen shore, or failing that another nearby.
  const shores = [site, ...shoreNearestTheLine(game, notes).slice(0, shoreSitesTriedForASideLoop)];
  // Keeping clear round the harbour site where any shore allows it (its land side stays open for carts and a smelter).
  const chosen = firstSideLoop(game, railway, shores);
  if (chosen === null) {
    return null;
  }
  const stationTile = stationTileNear(chosen.plan, chosen.shore);
  if (stationTile === null) {
    return null;
  }
  notes.harbourSite = chosen.shore;
  notes.sideLoop = chosen.plan;
  notes.rememberStation('harbourStation', stationTile);
  game.plannedStationTiles.push(stationTile);
  notes.keepClear(chosen.plan.newTiles.map((piece) => piece.tile));
  return chosen.plan;
}

/** The first shore a side loop reaches, trying every shore keeping clear round the site before any without. */
function firstSideLoop(game: PlaythroughGame, railway: LoopRailway, shores: readonly TileCoordinate[]): { readonly shore: TileCoordinate; readonly plan: StretchPlan } | null {
  for (const keepsRoundClear of [true, false]) {
    for (const shore of shores) {
      const plan = sideLoopTowards(game, railway, shore, { withinTiles: sideLoopReachTiles, dragEndsTilesAway, keepsRoundClear });
      if (plan !== null) {
        return { shore, plan };
      }
    }
  }
  return null;
}

// Harbour built

export function buildHomeHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build the home harbour on the chosen shore', {
    kind: 'harbour',
    island: (game) => game.homeIsland(),
    // Only where the station on the side loop can send its carts: a harbour hemmed in by track gets nothing.
    // Best by the side loop's station; failing that, where any other station's carts reach.
    sitesBestFirst: (game, sites) => {
      const sideLoopStation = notes.plannedStationTile('harbourStation');
      const otherStations = Object.values(game.state.railways[game.homeIsland().id]?.stations ?? {}).map((station) => station.tile);
      const clear = clearOf(notes, sites);
      for (const stationTiles of [sideLoopStation === null ? [] : [sideLoopStation], otherStations]) {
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
