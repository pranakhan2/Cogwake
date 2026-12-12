// The land growing back. Each tick every tile below full gains
//
//   regrowthSharePerMinute × (1 − share) × vigour   (as a share of full, per minute)
//
// where vigour = bareGroundVigour + the rest split between the tile's own
// share and the average share of its neighbours of the same ground. So a
// thinned forest recovers well, a clear-felled patch among standing trees
// recovers from its neighbours, and a bare patch with nothing round it
// takes a long time; and growth slows again as a tile nears full.
// Growth is worked out for every tile from the land as it was at the start
// of the tick, then applied, so the order tiles are visited in never matters.

import type { GameData, NaturalResourceDefinition } from '../../game-data';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { allNeighboursOf, tileAt } from '../world/tileMap';
import { groundRuleFor, setAmountOnTile, shareOfFullOnTile } from './groundRules';

const secondsPerMinute = 60;

export function regrowTheLand(state: GameState, data: GameData): void {
  const growth: { tileIndex: number; ground: NaturalResourceDefinition; amount: number }[] = [];
  for (const key of Object.keys(state.naturalResources.amountByTileIndex)) {
    const tileIndex = Number(key);
    const ground = groundOfTile(state, data, tileIndex);
    if (ground !== null) {
      const sharePerSecond = regrowthSharePerMinute(state, ground, tileIndex) / secondsPerMinute;
      growth.push({ tileIndex, ground, amount: sharePerSecond * secondsPerTick(data) * ground.fullAmountPerTile });
    }
  }
  for (const { tileIndex, ground, amount } of growth) {
    const current = state.naturalResources.amountByTileIndex[tileIndex] ?? ground.fullAmountPerTile;
    setAmountOnTile(state, ground, tileIndex, current + amount);
  }
}

/** How fast the tile grows back now, as a share of full per minute. */
export function regrowthSharePerMinute(state: GameState, ground: NaturalResourceDefinition, tileIndex: number): number {
  const share = shareOfFullOnTile(state, ground, tileIndex);
  const neighbourShare = averageNeighbourShare(state, ground, tileIndex);
  const growingVigour = (1 - ground.neighbourVigourShare) * share + ground.neighbourVigourShare * neighbourShare;
  const vigour = ground.bareGroundVigour + (1 - ground.bareGroundVigour) * growingVigour;
  return ground.regrowthSharePerMinute * (1 - share) * vigour;
}

/** The average share of full of the surrounding tiles of the same ground; 0 for a tile with none. */
function averageNeighbourShare(state: GameState, ground: NaturalResourceDefinition, tileIndex: number): number {
  const width = state.map.widthTiles;
  const coordinate = { column: tileIndex % width, row: Math.floor(tileIndex / width) };
  const sameGround = allNeighboursOf(state.map, coordinate).filter((neighbour) => tileAt(state.map, neighbour)?.terrain === ground.terrain);
  if (sameGround.length === 0) {
    return 0;
  }
  const total = sameGround.reduce((sum, neighbour) => sum + shareOfFullOnTile(state, ground, neighbour.row * width + neighbour.column), 0);
  return total / sameGround.length;
}

function groundOfTile(state: GameState, data: GameData, tileIndex: number): NaturalResourceDefinition | null {
  const terrain = state.map.tiles[tileIndex]?.terrain;
  return terrain === undefined ? null : groundRuleFor(data, terrain);
}
