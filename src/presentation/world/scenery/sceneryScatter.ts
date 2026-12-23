// Where scenery stands. Each tile's plantings (see terrainPlanting) are
// placed from the game seed and the tile's position, so the same world
// always grows the same trees. Items share a tile out between its four
// quarters and jitter within them, which spreads them evenly without looking
// planted; crop fields fill their tile; reeds look for the water's edge.
// Nothing is left standing in the sea, and each item gets a slight tint of
// its own so a wood or a patchwork of fields is never one flat colour.
// Scenery on worked land is then given its part in showing the land's stock
// (see landPlanting).

import { openGroundOf } from '../openGround';
import type { TileMap } from '../../../simulation';
import { hashToFraction } from '../seededNoise';
import { withLandParts, type ScatteredItem } from './landPlanting';
import type { SceneryItem, SceneryKind, SceneryTint } from './sceneryKinds';
import { plantingsFor, type Planting } from './terrainPlanting';

/** Items keep this far inside their tile so trees do not crowd buildings on neighbouring tiles. */
const tileInsetTiles = 0.12;
const quarterOffsetTiles = 0.22;
/** Land lower than this is beach awash with the sea, or the sea itself. */
const lowestDryGround = 0.015;
/** Reeds stand where the ground is between these heights: just in and just out of the water. */
const reedGround = { lowest: -0.05, highest: 0.03 } as const;
const waterlineSearchAttempts = 6;
/** No scenery stands this close to a drop deeper than the step; hillsides on the low islands are never so steep. */
const lipTiles = 0.15;
const deepestFootingStep = 0.6;

export function scatterScenery(map: TileMap, seed: number, groundHeightAt: (x: number, z: number) => number): SceneryItem[] {
  const items: SceneryItem[] = [];
  map.tiles.forEach((tile, tileIndex) => {
    const column = tileIndex % map.widthTiles;
    const row = Math.floor(tileIndex / map.widthTiles);
    const random = tileRandom(seed, column, row);
    const plantings = plantingsFor({ terrain: tile.terrain, openGround: openGroundOf(tile), column, row, seed, random });
    const tileItems: ScatteredItem[] = [];
    plantings.forEach((planting, slot) => {
      const spot = findSpot(planting, column, row, slot, random, groundHeightAt);
      if (spot !== null) {
        tileItems.push({ kind: planting.kind, tileIndex, ...spot, ...sizeAndTurn(planting.kind, column, row, random), tint: tintFor(planting.kind, random), thinningRank: random() });
      }
    });
    items.push(...withLandParts(tile.terrain, tileItems));
  });
  return items;
}

/** A stream of repeatable fractions for one tile. */
function tileRandom(seed: number, column: number, row: number): () => number {
  let draw = 0;
  return () => {
    draw += 1;
    return hashToFraction(seed + 5003, column, row, draw);
  };
}

function findSpot(
  planting: Planting,
  column: number,
  row: number,
  slot: number,
  random: () => number,
  groundHeightAt: (x: number, z: number) => number,
): { x: number; z: number } | null {
  switch (planting.spot) {
    case 'wholeTile':
      return { x: column, z: row };
    case 'waterline':
      for (let attempt = 0; attempt < waterlineSearchAttempts; attempt += 1) {
        const x = column + (random() - 0.5);
        const z = row + (random() - 0.5);
        const height = groundHeightAt(x, z);
        if (height > reedGround.lowest && height < reedGround.highest) {
          return { x, z };
        }
      }
      return null;
    case 'anywhere': {
      const quarter = (slot + Math.floor(random() * 4)) % 4;
      const jitterRange = 0.5 - quarterOffsetTiles - tileInsetTiles;
      const x = column + (quarter % 2 === 0 ? -quarterOffsetTiles : quarterOffsetTiles) + (random() * 2 - 1) * jitterRange;
      const z = row + (quarter < 2 ? -quarterOffsetTiles : quarterOffsetTiles) + (random() * 2 - 1) * jitterRange;
      return groundHeightAt(x, z) < lowestDryGround || isOnADrop(x, z, groundHeightAt) ? null : { x, z };
    }
  }
}

/** True on a cliff's face or at its very lip, where nothing would stay put. */
function isOnADrop(x: number, z: number, groundHeightAt: (x: number, z: number) => number): boolean {
  const height = groundHeightAt(x, z);
  const aroundIt = [groundHeightAt(x - lipTiles, z), groundHeightAt(x + lipTiles, z), groundHeightAt(x, z - lipTiles), groundHeightAt(x, z + lipTiles)];
  return aroundIt.some((other) => Math.abs(height - other) > deepestFootingStep);
}

/** Crop fields lie square to the map, with neighbouring fields' rows crossing; everything else turns freely. */
function sizeAndTurn(kind: SceneryKind, column: number, row: number, random: () => number): { scale: number; turnRadians: number } {
  if (kind.category === 'crops') {
    const quarterTurn = Math.PI / 2;
    return { scale: 1, turnRadians: ((column * 7 + row * 3) % 2) * quarterTurn };
  }
  const smallest = kind.category === 'tree' ? 0.8 : 0.75;
  return { scale: smallest + random() * 0.45, turnRadians: random() * Math.PI * 2 };
}

/** Trees and plants vary in brightness and warmth, fields in ripeness, stones a little in shade. */
function tintFor(kind: SceneryKind, random: () => number): SceneryTint {
  const brightness = 0.9 + random() * 0.18;
  const warmth = random();
  switch (kind.category) {
    case 'tree':
    case 'plant':
      return [brightness * (0.96 + 0.1 * warmth), brightness, brightness * (0.98 - 0.08 * warmth)];
    case 'crops':
      return [brightness * (0.97 + 0.06 * warmth), brightness * (0.99 - 0.03 * warmth), brightness * 0.96];
    default:
      return [brightness, brightness, brightness];
  }
}
