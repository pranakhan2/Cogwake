// Loading a version 3 save into the hand-drawn railway: old track and train
// lines are refunded, station buildings become goods back in storage,
// travelling workers stand idle, and the milestones map onto the new chain.
// A save whose land the new rules would spoil does not load.

import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import { chebyshevDistanceTiles, type GameState, islandStorageTotals, scaledDown, type TileCoordinate } from '../../src/simulation';
import { addAmounts } from '../../src/simulation/economy/resourceAmounts';
import { loadGameFromJson } from '../../src/simulation/saving/saveGame';
import { build, residentsOf } from '../helpers/smallWorld';
import { createGameWithEverythingUnlocked, findFreeTileOfTerrain, homeDepot, homeIsland } from '../helpers/testWorld';
import { addOldStation, oldMilestoneIds, versionThreeSave } from './versionThreeSaves';

const oldTrackTiles = 4;
const stationStorage = { food: 3 };
const trainCargo = { wood: 2 };

/** A small version 3 game: one station holding food, four tiles of track, one train line with cargo, a worker riding it and one employed at the station. */
function oldGame() {
  const state = createGameWithEverythingUnlocked();
  const island = homeIsland(state);
  const storageBefore = islandStorageTotals(state, gameData, island.id);
  const stationTile = findFreeTileOfTerrain(state, island, 'grass');
  addOldStation(state, 'building-old-station', stationTile, { ...stationStorage });
  const depot = homeDepot(state);
  const besideDepot = nearestFreeGrass(state, depot.tile, stationTile);
  const cottage = build(state, 'cottage', besideDepot.column, besideDepot.row);
  const [rider, stationHand] = residentsOf(state, cottage);
  const trackTiles = Array.from({ length: oldTrackTiles }, (_, index) => ({ column: depot.tile.column + index, row: depot.tile.row + 2 }));
  const trackSegments = { 'segment-1': { id: 'segment-1', fromStationId: 'building-old-station', toStationId: 'building-old-station', tiles: trackTiles } };
  const trainLines = {
    'line-1': { id: 'line-1', stopStationIds: ['building-old-station'], train: { cargo: [{ resource: 'wood', amount: trainCargo.wood }] } },
  };
  if (rider !== undefined) {
    rider.activity = { kind: 'ridingTrain', journey: { purpose: 'toWork', destinationId: depot.id, legs: [], currentLegIndex: 0 } };
    rider.position = { column: depot.tile.column + 0.4, row: depot.tile.row + 2 };
  }
  if (stationHand !== undefined) {
    stationHand.workplaceId = 'building-old-station';
  }
  return { state, storageBefore, old: versionThreeSave(state, trackSegments, trainLines), riderId: rider?.id, stationHandId: stationHand?.id };
}

/** A free grass tile close to `near` (where re-carving the land cannot reach), other than `notThis`. */
function nearestFreeGrass(state: GameState, near: TileCoordinate, notThis: TileCoordinate): TileCoordinate {
  const candidates = state.map.tiles
    .map((tile, index) => ({ tile, coordinate: { column: index % state.map.widthTiles, row: Math.floor(index / state.map.widthTiles) } }))
    .filter(({ tile, coordinate }) => tile.terrain === 'grass' && tile.buildingId === null && (coordinate.column !== notThis.column || coordinate.row !== notThis.row))
    .map(({ coordinate }) => coordinate)
    .sort((first, second) => chebyshevDistanceTiles(first, near) - chebyshevDistanceTiles(second, near));
  const nearest = candidates[0];
  if (nearest === undefined) {
    throw new Error('no free grass');
  }
  return nearest;
}

function load(old: unknown): GameState {
  const loaded = loadGameFromJson(JSON.stringify({ saveFormatVersion: 3, state: old }), gameData);
  if (!loaded.loaded) {
    throw new Error(`load failed: ${loaded.problem}`);
  }
  return loaded.state;
}

describe('converting a version 3 save', () => {
  it('removes the station building and refunds it, the track and the train with their goods', () => {
    const { storageBefore: before, old } = oldGame();
    const converted = load(old);
    const railway = gameData.railway;
    const trackCost = Object.fromEntries(Object.entries(railway.trackCostPerTile).map(([resource, perTile]) => [resource, (perTile ?? 0) * oldTrackTiles]));
    const refunds = [
      railway.stationCost,
      stationStorage,
      scaledDown(trackCost, railway.trackRefundFraction),
      trainCargo,
      scaledDown(railway.trains.locomotiveCost, railway.trainRefundFraction),
    ].reduce((total, amounts) => addAmounts(total, amounts), {});
    expect(islandStorageTotals(converted, gameData, homeIsland(converted).id)).toEqual(addAmounts(before, refunds));
    expect(converted.buildings['building-old-station']).toBeUndefined();
    expect(converted.map.tiles.some((tile) => tile.buildingId === 'building-old-station')).toBe(false);
    expect(converted.railways).toEqual({});
    expect(converted.works).toEqual({});
    expect(converted.heights.levels).toHaveLength(converted.map.widthTiles * converted.map.heightTiles);
  });

  it('stands a worker riding a train idle on a whole tile, and frees one employed at a station', () => {
    const { old, riderId, stationHandId } = oldGame();
    const converted = load(old);
    const rider = riderId === undefined ? undefined : converted.workers[riderId];
    expect(rider?.activity).toEqual({ kind: 'idle' });
    expect(Number.isInteger(rider?.position.column)).toBe(true);
    expect(stationHandId === undefined ? null : converted.workers[stationHandId]?.workplaceId).toBeNull();
  });

  it.each([
    [0, []],
    [2, []],
    [3, ['firstLine', 'ironHorse', 'roadInland', 'closeTheLoop', 'reachFarther', 'harbourBuilt']],
    [4, ['firstLine', 'ironHorse', 'roadInland', 'closeTheLoop', 'reachFarther', 'harbourBuilt', 'setSail']],
  ] as const)('maps %i completed old milestones onto the new chain', (completed, expected) => {
    const { old } = oldGame();
    const withMilestones = { ...old, progression: { ...old.progression, completedMilestoneIds: oldMilestoneIds.slice(0, completed) } };
    const converted = load(withMilestones);
    expect(converted.progression.completedMilestoneIds).toEqual(expected as readonly MilestoneId[]);
    expect(converted.progression.countsWhenMilestoneBegan).toEqual(converted.statistics);
  });

  it('refuses, as too old to convert, a save whose island leaves no room for a loop of track', () => {
    const { state } = oldGame();
    const island = homeIsland(state);
    let filled = 0;
    state.map.tiles.forEach((tile, index) => {
      if (tile.islandId === island.id && tile.buildingId === null && tile.terrain === 'grass') {
        const id = `building-filler-${filled}`;
        const coordinate = { column: index % state.map.widthTiles, row: Math.floor(index / state.map.widthTiles) };
        state.buildings[id] = { id, kind: 'cottage', tile: coordinate, islandId: island.id, storage: {}, assignedWorkerIds: [], production: null, housing: { residentWorkerIds: [], residentsAreFed: false, fedSecondsRemaining: 0 }, construction: null };
        state.map.tiles[index] = { ...tile, buildingId: id };
        filled += 1;
      }
    });
    const result = loadGameFromJson(JSON.stringify({ saveFormatVersion: 3, state: versionThreeSave(state) }), gameData);
    expect(result).toEqual({ loaded: false, problem: 'tooOldToConvert' });
  });
});
