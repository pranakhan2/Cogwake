// What the camera is looking at, as ambience hears it: how much of the view
// is shore and nearby sea (surf), open sea, forest (wind in the trees) and
// open land (birds). Each tile sampled counts by how central it is on
// screen. Pure: the caller supplies the samples.

import type { TerrainKind } from '../../game-data';

export interface TerrainSample {
  readonly terrain: TerrainKind;
  /** Ocean within a short distance of land, where waves break. */
  readonly isNearLand: boolean;
  /** How much this sample counts: 1 at the centre of the view, 0 off screen. */
  readonly weight: number;
}

export interface SceneComposition {
  /** Shares of the weighted view, each 0 to 1; together they make 1 (or 0 with nothing in view). */
  readonly shore: number;
  readonly openSea: number;
  readonly forest: number;
  readonly openLand: number;
}

export const emptyScene: SceneComposition = { shore: 0, openSea: 0, forest: 0, openLand: 0 };

export function composeScene(samples: readonly TerrainSample[]): SceneComposition {
  let total = 0;
  let shore = 0;
  let openSea = 0;
  let forest = 0;
  let openLand = 0;
  for (const sample of samples) {
    if (sample.weight <= 0) {
      continue;
    }
    total += sample.weight;
    if (sample.terrain === 'shore' || (sample.terrain === 'ocean' && sample.isNearLand)) {
      shore += sample.weight;
    } else if (sample.terrain === 'ocean') {
      openSea += sample.weight;
    } else if (sample.terrain === 'forest') {
      forest += sample.weight;
    } else {
      openLand += sample.weight;
    }
  }
  if (total === 0) {
    return emptyScene;
  }
  return { shore: shore / total, openSea: openSea / total, forest: forest / total, openLand: openLand / total };
}

/** For each tile of a row-major map, whether it is ocean within `reachTiles` of land. */
export function oceanNearLand(terrains: readonly TerrainKind[], widthTiles: number, reachTiles: number): boolean[] {
  const heightTiles = Math.floor(terrains.length / widthTiles);
  const isLand = (column: number, row: number) => column >= 0 && row >= 0 && column < widthTiles && row < heightTiles && terrains[row * widthTiles + column] !== 'ocean';
  return terrains.map((terrain, index) => {
    if (terrain !== 'ocean') {
      return false;
    }
    const column = index % widthTiles;
    const row = Math.floor(index / widthTiles);
    for (let rowOffset = -reachTiles; rowOffset <= reachTiles; rowOffset += 1) {
      for (let columnOffset = -reachTiles; columnOffset <= reachTiles; columnOffset += 1) {
        if (isLand(column + columnOffset, row + rowOffset)) {
          return true;
        }
      }
    }
    return false;
  });
}
