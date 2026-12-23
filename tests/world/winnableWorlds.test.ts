// Every world generation keeps can be won: on each seed, every building the
// slice needs has somewhere to stand where the carts that must serve it can
// reach it (docs/GAME_DESIGN.md section 8, "The land"). The depot's lumber
// camp and farm are generation's own guarantee; this checks the rest of the
// chain: a quarry, a harbour on each island facing the other, an iron mine
// a harbour's carts reach on the iron island, a smelter a harbour's carts
// reach at home, and room for cottages on both islands.

import { describe, expect, it } from 'vitest';
import { gameData, type BuildingKind, type GameData, type IslandRole } from '../../src/game-data';
import {
  createNewGame,
  edgeNeighboursOf,
  findPlacementRefusal,
  type GameState,
  islandIdFor,
  secondsTo,
  stepSeconds,
  tileAt,
  type TileCoordinate,
  travelGridOf,
  travelReachFrom,
} from '../../src/simulation';
import { harbourSitesFacing } from '../../src/simulation/world/harbourSites';
import { allCoordinatesOf } from '../../src/simulation/world/tileMap';
import { seedsForThisRun } from '../helpers/generatedWorlds';

const seeds = seedsForThisRun(Array.from({ length: 60 }, (_, index) => index + 1));
const everythingUnlocked: GameData = { ...gameData, initiallyUnlockedBuildings: Object.keys(gameData.buildings) as BuildingKind[] };

function islandTiles(state: GameState, role: IslandRole): TileCoordinate[] {
  return allCoordinatesOf(state.map).filter((tile) => tileAt(state.map, tile)?.islandId === islandIdFor(role));
}

function sitesFor(state: GameState, kind: BuildingKind, role: IslandRole): TileCoordinate[] {
  return islandTiles(state, role).filter((tile) => {
    const refusal = findPlacementRefusal(state, everythingUnlocked, kind, tile);
    return refusal === null || refusal.reason === 'cannotAfford';
  });
}

function harbourSites(state: GameState, role: IslandRole): TileCoordinate[] {
  const own = state.islands[islandIdFor(role)];
  const other = state.islands[islandIdFor(role === 'home' ? 'iron' : 'home')];
  const facing = own === undefined || other === undefined ? [] : harbourSitesFacing(state.map, islandTiles(state, role), own.centreTile, other.centreTile, (tile) => tileAt(state.map, tile)?.terrain ?? 'ocean');
  const placeable = new Set(sitesFor(state, 'harbour', role).map((tile) => `${tile.column},${tile.row}`));
  return facing.filter((tile) => placeable.has(`${tile.column},${tile.row}`));
}

/** True if carts from a hub on `hubTile` reach a building on one of `sites`, entering it across an edge as carts do. */
function cartsReachSomeSite(state: GameState, role: IslandRole, hubTile: TileCoordinate, sites: readonly TileCoordinate[]): boolean {
  const grid = travelGridOf(state, gameData, islandIdFor(role));
  const { pace, rangeSeconds } = gameData.roads.carts;
  const reach = travelReachFrom(grid, hubTile, pace, rangeSeconds);
  return sites.some((site) =>
    edgeNeighboursOf(state.map, site).some((door) => {
      const toDoor = secondsTo(reach, door);
      const lastStep = stepSeconds(grid, pace, door.row * grid.widthTiles + door.column, site.row * grid.widthTiles + site.column);
      return toDoor !== null && lastStep !== null && toDoor + lastStep <= rangeSeconds;
    }),
  );
}

describe('every kept world can be won', () => {
  it.each(seeds)('has a site for every building the slice needs, within the reach of the carts that serve it (seed %i)', (seed) => {
    const state = createNewGame(seed);
    expect(sitesFor(state, 'quarry', 'home').length).toBeGreaterThan(0);
    expect(sitesFor(state, 'cottage', 'home').length).toBeGreaterThan(0);
    expect(sitesFor(state, 'cottage', 'iron').length).toBeGreaterThan(0);
    const homeHarbours = harbourSites(state, 'home');
    const ironHarbours = harbourSites(state, 'iron');
    expect(homeHarbours.length).toBeGreaterThan(0);
    expect(ironHarbours.length).toBeGreaterThan(0);
    const mineSites = sitesFor(state, 'ironMine', 'iron');
    expect(ironHarbours.some((harbour) => cartsReachSomeSite(state, 'iron', harbour, mineSites))).toBe(true);
    const smelterSites = sitesFor(state, 'smelter', 'home');
    expect(homeHarbours.some((harbour) => cartsReachSomeSite(state, 'home', harbour, smelterSites))).toBe(true);
  });
});
