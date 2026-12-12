// Taking a batch's worth from the land. Each part of the batch comes from
// the worked tile that looks most worth working: the fullest, less a little
// for each tile of distance. Near tiles are worked first but never cleared
// while farther ones stand full, so a forest thins outward from the camp.

import type { NaturalResourceDefinition } from '../../game-data';
import type { GameState } from '../GameState';
import { amountOnTile, setAmountOnTile } from './groundRules';
import type { WorkedTile } from './workingArea';

/**
 * Takes `units` from the worked tiles, or as much as they hold. A batch is
 * taken a unit at a time so it can spread over neighbouring tiles.
 */
export function harvestFrom(state: GameState, ground: NaturalResourceDefinition, workedTiles: readonly WorkedTile[], units: number): void {
  let remaining = units;
  while (remaining > 0) {
    const best = mostWorthWorking(state, ground, workedTiles);
    if (best === null) {
      return;
    }
    const amount = amountOnTile(state, ground, best.tileIndex);
    const taken = Math.min(remaining, amount, 1);
    setAmountOnTile(state, ground, best.tileIndex, amount - taken);
    remaining -= taken;
  }
}

/** The worked tile with something on it that scores best; earlier tiles win ties, so the choice never varies. */
function mostWorthWorking(state: GameState, ground: NaturalResourceDefinition, workedTiles: readonly WorkedTile[]): WorkedTile | null {
  let best: WorkedTile | null = null;
  let bestScore = -Infinity;
  for (const worked of workedTiles) {
    const amount = amountOnTile(state, ground, worked.tileIndex);
    const score = amount / ground.fullAmountPerTile - worked.distanceTiles * ground.preferenceLostPerTileOfDistance;
    if (amount > 0 && score > bestScore) {
      best = worked;
      bestScore = score;
    }
  }
  return best;
}
