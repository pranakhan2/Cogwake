// Ways a new player might start badly, as the owner did in their first
// session: producers the depot cannot reach, too few workers, cottages far
// from food, every plank spent on the wrong thing. Each places buildings
// through ordinary commands, on plausible but imperfect sites.

import { gameData, type BuildingKind } from '../../src/game-data';
import { chebyshevDistanceTiles, routeStretchFor, type TileCoordinate } from '../../src/simulation';
import type { PlaythroughGame } from '../playthrough/playthroughGame';

export interface WrongStart {
  readonly name: string;
  readonly play: (game: PlaythroughGame) => void;
}

/** Places the building on the first accepted site whose distance from the depot is within the range. */
function placeAtDistanceFromDepot(game: PlaythroughGame, kind: BuildingKind, nearest: number, farthest: number): TileCoordinate | null {
  const depot = game.homeDepot();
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

/** No wrong start at all: the player the pacing is measured on. */
export const followsFromTheStart: WrongStart = { name: 'a player who simply follows the goal card', play: () => undefined };

export const wrongStarts: readonly WrongStart[] = [
  followsFromTheStart,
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
    name: 'a short line of track drawn straight out from beside the depot and left unfinished',
    play: (game) => {
      const depot = game.homeDepot().tile;
      for (const [columnStep, rowStep] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const from = { column: depot.column + columnStep * 2, row: depot.row + rowStep * 2 };
        const to = { column: depot.column + columnStep * 7, row: depot.row + rowStep * 7 };
        const { plan } = routeStretchFor(game.state, gameData, { from, to });
        if (plan.isBuildable && game.layStretch(plan).succeeded) {
          return;
        }
      }
    },
  },
];
