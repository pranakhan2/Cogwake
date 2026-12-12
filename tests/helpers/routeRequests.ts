// Drawn routes for property tests of the track and road routers: pairs of
// tiles on an island of a real generated world, picked by a small seeded
// generator so every run asks for the same routes, with now and then a tile
// the finger passed through on the way.

import type { GameState, TileCoordinate } from '../../src/simulation/GameState';
import type { RouteRequest } from '../../src/simulation/routing/routeTypes';

/** The same pseudo-random sequence for the same seed (a linear congruential generator). */
function seededSequence(seed: number): () => number {
  let value = seed * 7919 + 17;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

export function landTilesOf(state: GameState, islandId: string): TileCoordinate[] {
  const width = state.map.widthTiles;
  return state.map.tiles.flatMap((tile, index) =>
    tile.islandId === islandId && tile.terrain !== 'ocean' ? [{ column: index % width, row: Math.floor(index / width) }] : [],
  );
}

export function routeRequestsOn(land: readonly TileCoordinate[], seed: number, count: number): RouteRequest[] {
  const next = seededSequence(seed);
  const pick = (): TileCoordinate => land[Math.floor(next() * land.length)] ?? { column: 0, row: 0 };
  return Array.from({ length: count }, () => {
    const from = pick();
    const to = pick();
    return next() < 0.3 ? { from, to, through: [pick()] } : { from, to };
  });
}
