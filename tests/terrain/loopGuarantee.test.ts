// The loop guarantee (docs/GAME_DESIGN.md section 8, "The land"): on every
// generated world, a loop of track of a reasonable length can be built on the
// home island passing near the depot, forest, rock and fertile soil, and on
// the iron island passing near the ore, rock, forest and a harbour site facing
// home. Each loop found is checked by planCircuit itself, so it obeys every
// track rule: climbs, bridges, free land and length.

import { describe, expect, it } from 'vitest';
import { loopRailwaySettings } from '../../src/game-data/loopRailway';
import { railwaySettings } from '../../src/game-data/railway';
import type { TerrainKind } from '../../src/game-data';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import { planCircuit } from '../../src/simulation/loopRailway/circuitPlanning';
import { findLoopNearSites, type SurveySite } from '../../src/simulation/railway/loopSurvey';
import type { TrackGround } from '../../src/simulation/railway/trackGround';
import { harbourSitesFacing } from '../../src/simulation/world/harbourSites';
import { allCoordinatesOf, tileAt } from '../../src/simulation/world/tileMap';
import type { TileMap } from '../../src/simulation/world/worldState';
import { generatedLand, homeIslandId, ironIslandId, testSeeds } from './generatedLand';

function terrainSite(map: TileMap, islandId: string, terrain: TerrainKind): SurveySite {
  return {
    name: terrain,
    tiles: allCoordinatesOf(map).filter((tile) => tileAt(map, tile)?.islandId === islandId && tileAt(map, tile)?.terrain === terrain),
  };
}

function expectBuildableLoop(ground: TrackGround, islandId: string, sites: readonly SurveySite[]): void {
  sites.forEach((site) => expect(site.tiles.length, `${site.name} on ${islandId}`).toBeGreaterThan(0));
  const loop = findLoopNearSites(ground, islandId, sites, loopRailwaySettings);
  expect(loop, `a loop on ${islandId}`).not.toBeNull();
  const route = loop ?? [];
  const lengthTiles = route.length - 1;
  expect(lengthTiles).toBeGreaterThanOrEqual(railwaySettings.loopGuarantee.shortestLoopTiles);
  expect(lengthTiles).toBeLessThanOrEqual(railwaySettings.loopGuarantee.longestLoopTiles);
  // The survey closes the loop on its first tile; a first loop lists each tile once.
  const plan = planCircuit(ground, createEmptyLoopRailway(islandId), { kind: 'firstLoop', routeTiles: route.slice(0, -1), returnLegTileKeys: new Set<string>() }, loopRailwaySettings);
  expect(plan.refusals).toEqual([]);
  expect(plan).toMatchObject({ isBuildable: true, kind: 'firstLoop', islandId });
  for (const site of sites) {
    const nearest = Math.min(
      ...route.flatMap((track) => site.tiles.map((tile) => Math.max(Math.abs(track.column - tile.column), Math.abs(track.row - tile.row)))),
    );
    expect(nearest, `loop passes near ${site.name}`).toBeLessThanOrEqual(railwaySettings.loopGuarantee.siteReachTiles);
  }
}

describe('a loop can always be built near what each island needs', () => {
  it.each(testSeeds)('on the home and iron islands (seed %i)', (seed) => {
    const { game, map, heights } = generatedLand(seed);
    const ground: TrackGround = { map, heights };
    const depot = Object.values(game.buildings)[0];
    const homeCentre = game.islands[homeIslandId]?.centreTile ?? { column: 0, row: 0 };
    const ironCentre = game.islands[ironIslandId]?.centreTile ?? { column: 0, row: 0 };
    expectBuildableLoop(ground, homeIslandId, [
      { name: 'depot', tiles: depot === undefined ? [] : [depot.tile] },
      terrainSite(map, homeIslandId, 'forest'),
      terrainSite(map, homeIslandId, 'rock'),
      terrainSite(map, homeIslandId, 'fertileSoil'),
    ]);
    const ironTiles = allCoordinatesOf(map).filter((tile) => tileAt(map, tile)?.islandId === ironIslandId);
    const terrainAt = (tile: { column: number; row: number }) => tileAt(map, tile)?.terrain ?? 'ocean';
    expectBuildableLoop(ground, ironIslandId, [
      terrainSite(map, ironIslandId, 'ironOreDeposit'),
      terrainSite(map, ironIslandId, 'rock'),
      terrainSite(map, ironIslandId, 'forest'),
      { name: 'harbour site facing home', tiles: harbourSitesFacing(map, ironTiles, ironCentre, homeCentre, terrainAt) },
    ]);
  });
});
