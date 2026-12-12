// Steps of the scripted player's plan on the home island after the first
// train: a road that brings a far producer within the carts' reach, another
// depot when the stores are full, the rest of the loop, and a longer train
// once the harbour wants goods too.

import { gameData } from '../../src/game-data';
import type { TileCoordinate } from '../../src/simulation';
import { clearOf } from './homeIslandSteps';
import { homeDepot, type PlaceRole, type PlayerNotes } from './playerNotes';
import { buildStep, commandStep, wheneverNeededFor } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';
import { isBeyondCartReach, isInCartReach, isOnOrNextToAny, nearestFirst, straightDistanceTiles } from './siteFinding';
import { layTrackStep, roadToNearestHubStep, roadWouldBringIn, waitForWorksOn } from './transportSteps';

/** How long the player watches full stores before building another depot. */
const secondsToWatchFullStores = 60;
/** Sites for the road's lumber camp that the player keeps in mind, nearest first. */
const roadSitesTried = 8;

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
      const beyondReach = nearestFirst(
        clearOf(notes, sites).filter(
          (site) => hubs.every((hub) => isBeyondCartReach(game, hub, site)) && straightDistanceTiles(site, depot) <= 14 && !isOnOrNextToAny(site, [...notes.keptClearTiles()]),
        ),
        depot,
      );
      const helped: TileCoordinate[] = [];
      for (const site of beyondReach) {
        if (helped.length >= roadSitesTried) {
          break;
        }
        if (roadWouldBringIn(game, notes, depot.islandId, site)) {
          helped.push(site);
        }
      }
      return helped;
    },
    remember: notes.remember('roadProducer'),
  });
}

export function layRoadToRoadProducer(notes: PlayerNotes): PlayerStep {
  return roadToNearestHubStep('lay the road the game suggests from the far lumber camp to the nearest hub', notes, 'roadProducer');
}

// Close the loop

/**
 * With the depot full of some good, trains and carts have nowhere to take
 * it: a closed loop carries nothing and a road brings nothing in. If that
 * lasts a minute while the player waits on a goal, they build another depot
 * by a station the first depot's carts do not reach, the distant one first
 * (or failing that by any station).
 */
export function buildDepotWhenStoresAreFull(notes: PlayerNotes, role: PlaceRole): PlayerStep {
  const build = buildStep('build another depot beside a far station', {
    kind: 'depot',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      const distant = notes.station(game, 'distantStation');
      const otherStations = stationTiles(game).filter((tile) => isBeyondCartReach(game, depot, tile));
      // Failing those, beside any station: more room helps even within the first depot's reach.
      for (const stationTile of [...(distant === null ? [] : [distant.tile]), ...otherStations, ...stationTiles(game)]) {
        const near = nearestFirst(clearOf(notes, sites).filter((site) => isInCartReach(game, stationTile, site)), stationTile);
        if (near.length > 0) {
          return near;
        }
      }
      return [];
    },
    remember: notes.remember(role),
  });
  return wheneverNeededFor(secondsToWatchFullStores, storesAreFull, build);
}

function storesAreFull(game: PlaythroughGame): boolean {
  return game.buildingsOf('depot', game.homeIsland()).some((depot) => {
    // Full once no further cart load fits.
    const capacity = gameData.buildings.depot.storageCapacityPerResource - gameData.roads.carts.loadUnits;
    return Object.values(depot.storage).some((amount) => (amount ?? 0) > capacity);
  });
}

export function layClosingStretch(notes: PlayerNotes): PlayerStep {
  return layTrackStep('lay the rest of the loop, closing it', () => notes.requireLoop().closingStretch, notes);
}

export function waitForTrackWorks(notes: PlayerNotes, description: string): PlayerStep {
  return waitForWorksOn(description, notes);
}

function stationTiles(game: PlaythroughGame): TileCoordinate[] {
  return Object.values(game.state.railways[game.homeIsland().id]?.stations ?? {}).map((station) => station.tile);
}

/** With goods for the harbour as well as the depot, the player gives the train more goods wagons. */
export function lengthenTheTrain(): PlayerStep {
  const wagons = ['goodsWagon', 'goodsWagon', 'goodsWagon', 'passengerCarriage'] as const;
  return commandStep('give the train three goods wagons and a passenger carriage', (game) => {
    const railway = game.state.railways[game.homeIsland().id];
    const train = railway === undefined ? undefined : Object.values(railway.trains)[0];
    if (train === undefined) {
      return waitingOn('a train');
    }
    const result = game.simulation.submit({ kind: 'setTrainWagons', trainId: train.id, wagons });
    if (result.succeeded) {
      return done;
    }
    return result.refusal.reason === 'cannotAfford'
      ? waitingOn(`${Object.keys(result.refusal.missingResources).join(', ')} for the wagons`)
      : waitingOn(`the wagons to be accepted (refused: ${result.refusal.reason})`);
  });
}
