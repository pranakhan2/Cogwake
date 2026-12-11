import { describe, expect, it } from 'vitest';
import { gameData, type BuildingKind } from '../../src/game-data';
import { demolishBuilding } from '../../src/simulation/commands/demolishBuilding';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import type { Building, GameState, TileCoordinate } from '../../src/simulation/GameState';
import { tileAt } from '../../src/simulation/world/tileMap';
import {
  createGameWithEverythingUnlocked,
  findFreeTile,
  findFreeTileOfTerrain,
  homeDepot,
  homeIsland,
  placeFinished,
  requireValue,
  setStorage,
  terrainAt,
  touchesOceanAlongAnEdge,
} from '../helpers/testWorld';

/** A placed and finished building, so the tests see it at work. */
function build(state: GameState, buildingKind: BuildingKind, tile: TileCoordinate): Building {
  return placeFinished(state, buildingKind, tile);
}

function placeSite(state: GameState, buildingKind: BuildingKind, tile: TileCoordinate): Building {
  const result = placeBuilding(state, gameData, { kind: 'placeBuilding', buildingKind, tile });
  return requireValue(result.succeeded && result.createdId ? state.buildings[result.createdId] : null, buildingKind);
}

function demolish(state: GameState, buildingId: string) {
  return demolishBuilding(state, gameData, { kind: 'demolishBuilding', buildingId });
}

function grassTile(state: GameState): TileCoordinate {
  return findFreeTileOfTerrain(state, homeIsland(state), 'grass');
}

describe('demolishBuilding', () => {
  it('removes the building from the state and frees its tile', () => {
    const state = createGameWithEverythingUnlocked();
    const tile = grassTile(state);
    const cottage = build(state, 'cottage', tile);
    expect(demolish(state, cottage.id)).toEqual({ succeeded: true, createdId: null });
    expect(state.buildings[cottage.id]).toBeUndefined();
    expect(tileAt(state.map, tile)?.buildingId).toBeNull();
  });

  it('refunds the construction cost and stored goods to the island storage', () => {
    const state = createGameWithEverythingUnlocked();
    const soil = findFreeTileOfTerrain(state, homeIsland(state), 'fertileSoil');
    const farm = build(state, 'farm', soil);
    setStorage(farm, { food: 4 });
    setStorage(homeDepot(state), { wood: 1 });
    demolish(state, farm.id);
    expect(homeDepot(state).storage).toEqual({ wood: 1 + (gameData.buildings.farm.constructionCost.wood ?? 0), food: 4 });
  });

  it('loses refunded goods that do not fit in the island storage', () => {
    const state = createGameWithEverythingUnlocked();
    const cottage = build(state, 'cottage', grassTile(state));
    const capacity = gameData.buildings.depot.storageCapacityPerResource;
    setStorage(homeDepot(state), { wood: capacity });
    demolish(state, cottage.id);
    expect(homeDepot(state).storage.wood).toBe(capacity);
  });

  it('refuses an unknown building', () => {
    const state = createGameWithEverythingUnlocked();
    expect(demolish(state, 'building-999')).toEqual({ succeeded: false, refusal: { reason: 'buildingNotFound' } });
  });

  it('keeps at least one storehouse on every island', () => {
    const state = createGameWithEverythingUnlocked();
    const onlyDepot = homeDepot(state);
    expect(demolish(state, onlyDepot.id)).toEqual({ succeeded: false, refusal: { reason: 'lastStorehouseOnIsland' } });
    const secondDepot = build(state, 'depot', grassTile(state));
    expect(demolish(state, onlyDepot.id).succeeded).toBe(true);
    expect(state.buildings[secondDepot.id]).toBeDefined();
  });

  it('moves the old storehouse\'s goods into the island\'s other storehouses', () => {
    const state = createGameWithEverythingUnlocked();
    const firstDepot = homeDepot(state);
    const secondDepot = build(state, 'depot', grassTile(state));
    setStorage(firstDepot, { stone: 12 });
    setStorage(secondDepot, {});
    demolish(state, firstDepot.id);
    expect(secondDepot.storage).toEqual({ stone: 12 + 10, wood: 20 });
  });

  it('refuses a station that is a stop of a train line', () => {
    const state = createGameWithEverythingUnlocked();
    const station = build(state, 'station', grassTile(state));
    state.trainLines['trainLine-test'] = {
      id: 'trainLine-test',
      stopStationIds: [station.id, 'building-elsewhere'],
      trackSegmentIds: [],
      train: {
        distanceAlongRouteTiles: 0,
        travelDirection: 'towardsLastStop',
        stoppedAt: null,
        cargo: [],
        passengerWorkerIds: [],
        position: station.tile,
        previousPosition: station.tile,
      },
    };
    expect(demolish(state, station.id)).toEqual({ succeeded: false, refusal: { reason: 'stationServesTrainLine' } });
  });

  it('refuses a harbour at either end of a sea route', () => {
    const state = createGameWithEverythingUnlocked();
    const site = findFreeTile(
      state,
      homeIsland(state),
      (coordinate) => terrainAt(state, coordinate) === 'shore' && touchesOceanAlongAnEdge(state, coordinate),
    );
    const harbour = build(state, 'harbour', site);
    state.seaRoutes['seaRoute-test'] = {
      id: 'seaRoute-test',
      originHarbourId: 'building-elsewhere',
      destinationHarbourId: harbour.id,
      waterPath: [],
      manifests: { outbound: [], return: [] },
      ship: {
        distanceAlongPathTiles: 0,
        travelDirection: 'outbound',
        dockedAt: null,
        cargo: {},
        position: site,
        previousPosition: site,
      },
    };
    expect(demolish(state, harbour.id)).toEqual({ succeeded: false, refusal: { reason: 'harbourServesSeaRoute' } });
  });

  it('removes a cottage\'s residents from the world and from their workplaces', () => {
    const state = createGameWithEverythingUnlocked();
    const cottage = build(state, 'cottage', grassTile(state));
    const farm = build(state, 'farm', findFreeTileOfTerrain(state, homeIsland(state), 'fertileSoil'));
    const residentIds = [...(cottage.housing?.residentWorkerIds ?? [])];
    const employedResident = requireValue(state.workers[residentIds[0] ?? ''], 'resident');
    employedResident.workplaceId = farm.id;
    farm.assignedWorkerIds.push(employedResident.id);
    demolish(state, cottage.id);
    expect(residentIds.every((id) => state.workers[id] === undefined)).toBe(true);
    expect(farm.assignedWorkerIds).toEqual([]);
  });

  it('leaves a demolished workplace\'s workers unemployed, idling those at or heading to it', () => {
    const state = createGameWithEverythingUnlocked();
    const cottage = build(state, 'cottage', grassTile(state));
    const farm = build(state, 'farm', findFreeTileOfTerrain(state, homeIsland(state), 'fertileSoil'));
    const [workingId, restingId] = cottage.housing?.residentWorkerIds ?? [];
    const working = requireValue(state.workers[workingId ?? ''], 'working resident');
    const resting = requireValue(state.workers[restingId ?? ''], 'resting resident');
    for (const worker of [working, resting]) {
      worker.workplaceId = farm.id;
      farm.assignedWorkerIds.push(worker.id);
    }
    working.activity = { kind: 'atWork', shiftSecondsRemaining: 10 };
    resting.activity = { kind: 'atHome', restSecondsRemaining: 10 };
    demolish(state, farm.id);
    expect(working.workplaceId).toBeNull();
    expect(working.activity).toEqual({ kind: 'idle' });
    expect(resting.workplaceId).toBeNull();
    expect(resting.activity).toEqual({ kind: 'atHome', restSecondsRemaining: 10 });
  });

  it('refunds the full cost of a construction site and lets its builders go', () => {
    const state = createGameWithEverythingUnlocked();
    const cottage = build(state, 'cottage', grassTile(state));
    const woodBefore = homeDepot(state).storage.wood ?? 0;
    const site = placeSite(state, 'depot', grassTile(state));
    const builder = requireValue(state.workers[cottage.housing?.residentWorkerIds[0] ?? ''], 'builder');
    builder.workplaceId = site.id;
    site.construction?.builderWorkerIds.push(builder.id);
    builder.activity = { kind: 'atWork', shiftSecondsRemaining: 10 };
    expect(demolish(state, site.id).succeeded).toBe(true);
    expect(homeDepot(state).storage.wood).toBe(woodBefore);
    expect(builder.workplaceId).toBeNull();
    expect(builder.activity).toEqual({ kind: 'idle' });
  });

  it('does not count a storehouse still under construction as the one an island keeps', () => {
    const state = createGameWithEverythingUnlocked();
    const depotSite = placeSite(state, 'depot', grassTile(state));
    expect(demolish(state, homeDepot(state).id)).toEqual({ succeeded: false, refusal: { reason: 'lastStorehouseOnIsland' } });
    expect(demolish(state, depotSite.id).succeeded).toBe(true);
  });
});
