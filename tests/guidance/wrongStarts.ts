// @ts-nocheck -- awaiting interface port: written for the old transport model; see tests/helpers/skipReasons.ts.
// Ways a new player might start badly, as the owner did in their first
// session: producers the depot cannot reach, too few workers, cottages far
// from food, every plank spent on the wrong thing. Each places buildings
// through ordinary commands, on plausible but imperfect sites.

import type { BuildingKind } from '../../src/game-data';
import { chebyshevDistanceTiles, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from '../playthrough/playthroughGame';
import { homeDepot } from '../playthrough/playerNotes';

export interface WrongStart {
  readonly name: string;
  readonly play: (game: PlaythroughGame) => void;
}

/** Places the building on the first accepted site whose distance from the depot is within the range. */
function placeAtDistanceFromDepot(game: PlaythroughGame, kind: BuildingKind, nearest: number, farthest: number): TileCoordinate | null {
  const depot = homeDepot(game);
  const sites = game
    .sitesFor(kind, game.homeIsland())
    .filter((site) => {
      const distance = chebyshevDistanceTiles(site, depot.tile);
      return distance >= nearest && distance <= farthest;
    })
    .sort((first, second) => chebyshevDistanceTiles(first, depot.tile) - chebyshevDistanceTiles(second, depot.tile));
  for (const site of sites) {
    if (game.place(kind, site).succeeded) {
      return site;
    }
  }
  return null;
}

/** Places the building on the first accepted site within the range of `near`. */
function placeNear(game: PlaythroughGame, kind: BuildingKind, near: TileCoordinate, nearest: number, farthest: number): void {
  const sites = game
    .sitesFor(kind, game.homeIsland())
    .filter((site) => {
      const distance = chebyshevDistanceTiles(site, near);
      return distance >= nearest && distance <= farthest;
    });
  for (const site of sites) {
    if (game.place(kind, site).succeeded) {
      return;
    }
  }
}

export const wrongStarts: readonly WrongStart[] = [
  { name: 'a player who simply follows the goal card', play: () => undefined },
  {
    name: "the owner's session: a lumber camp out of the depot's reach, a farm, one cottage by the camp",
    play: (game) => {
      const camp = placeAtDistanceFromDepot(game, 'lumberCamp', 6, 9);
      placeAtDistanceFromDepot(game, 'farm', 2, 4);
      if (camp !== null) {
        placeNear(game, 'cottage', camp, 2, 3);
      }
    },
  },
  {
    name: 'a lumber camp and a farm far from the depot, and nobody to work them',
    play: (game) => {
      placeAtDistanceFromDepot(game, 'lumberCamp', 7, 12);
      placeAtDistanceFromDepot(game, 'farm', 7, 12);
    },
  },
  {
    name: 'every plank spent on cottages scattered across the island',
    play: (game) => {
      for (let cottage = 0; cottage < 6; cottage += 1) {
        placeAtDistanceFromDepot(game, 'cottage', 5 + cottage, 12);
      }
    },
  },
  {
    name: 'two stations first, with nothing for them to serve',
    play: (game) => {
      placeAtDistanceFromDepot(game, 'station', 3, 5);
      placeAtDistanceFromDepot(game, 'station', 8, 10);
    },
  },
];
