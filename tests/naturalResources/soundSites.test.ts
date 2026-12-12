// Guidance prefers producer sites with land enough to work: a quarry beside
// a lone rock strips it in minutes. Measured as the land a producer would
// find in its working area if built on the site now.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { hasSoundLand, soundLandFirst } from '../../src/interface/guidance/buildingSites';
import { groundHarvestedBy, landInReachOfSite } from '../../src/simulation';
import { homeIslandId } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';
import { worldWithGround } from './landTestGround';

const rock = requireValue(groundHarvestedBy(gameData, 'quarry'), 'rock rule');

describe('sound sites for producers', () => {
  it('counts the full land in reach of a site, leaving out the tile the building covers', () => {
    const state = worldWithGround('rock', [{ fromColumn: 4, toColumn: 6, fromRow: 4, toRow: 6 }]);
    expect(landInReachOfSite(state, gameData, 'quarry', { column: 5, row: 5 }, homeIslandId)).toBe(8 * rock.fullAmountPerTile);
    expect(landInReachOfSite(state, gameData, 'cottage', { column: 5, row: 5 }, homeIslandId)).toBeNull();
  });

  it('puts sites beside a patch of rock ahead of sites beside a lone rock', () => {
    const state = worldWithGround('rock', [
      { fromColumn: 2, toColumn: 2, fromRow: 2, toRow: 2 },
      { fromColumn: 10, toColumn: 12, fromRow: 4, toRow: 6 },
    ]);
    const byLoneRock = { column: 3, row: 2 };
    const byPatch = { column: 9, row: 5 };
    expect(hasSoundLand(state, gameData, 'quarry', homeIslandId, byLoneRock)).toBe(false);
    expect(hasSoundLand(state, gameData, 'quarry', homeIslandId, byPatch)).toBe(true);
    expect(soundLandFirst(state, gameData, 'quarry', homeIslandId, [byLoneRock, byPatch])).toEqual([byPatch, byLoneRock]);
    // Buildings that harvest nothing keep their order.
    expect(soundLandFirst(state, gameData, 'cottage', homeIslandId, [byLoneRock, byPatch])).toEqual([byLoneRock, byPatch]);
  });
});
