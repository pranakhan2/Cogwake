import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { Building, GameState, SeaRoute } from '../../src/simulation/GameState';
import { createSeaRoute } from '../../src/simulation/shipping/createSeaRoute';
import { removeSeaRoute } from '../../src/simulation/shipping/removeSeaRoute';
import { setSeaRouteManifest } from '../../src/simulation/shipping/setSeaRouteManifest';
import { advanceShips } from '../../src/simulation/shipping/shipSystem';
import { shipPlacement } from '../../src/simulation/shipping/shipPlacement';
import { tileAt } from '../../src/simulation/world/tileMap';
import { requireValue, setStorage } from '../helpers/testWorld';
import { bendsIn, buildAt, createHandBuiltWorld, stepsOnlyAcrossEdges } from './handBuiltWorld';

// Two islands; harbours stand on the shore tiles facing the strait.
const archipelago = ['~~~~~~~~~~~~~~~', '~..,~~~~~~~,..~', '~..,~~~~~~~,..~', '~...~~~~~~~...~', '~~~~~~~~~~~~~~~'];

function twoHarbours() {
  const state = createHandBuiltWorld(archipelago);
  const homeHarbour = buildAt(state, 'harbour', 3, 1);
  const ironHarbour = buildAt(state, 'harbour', 11, 1);
  return { state, homeHarbour, ironHarbour };
}

function create(state: GameState, origin: Building, destination: Building) {
  return createSeaRoute(state, gameData, {
    kind: 'createSeaRoute',
    originHarbourId: origin.id,
    destinationHarbourId: destination.id,
  });
}

function createdRoute(state: GameState, origin: Building, destination: Building): SeaRoute {
  const result = create(state, origin, destination);
  return requireValue(result.succeeded ? state.seaRoutes[result.createdId ?? ''] : null, 'sea route');
}

function runShipsUntil(state: GameState, isDone: () => boolean, maximumSeconds = 120): void {
  for (let tick = 0; tick < maximumSeconds * gameData.simulation.ticksPerSecond; tick += 1) {
    if (isDone()) {
      return;
    }
    advanceShips(state, gameData);
  }
  throw new Error('Ship did not get there in time');
}

describe('createSeaRoute', () => {
  it('routes the ship over ocean, in edge steps, between the moorings beside each harbour', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    expect(route.waterPath[0]).toEqual({ column: 4, row: 1 });
    expect(route.waterPath[route.waterPath.length - 1]).toEqual({ column: 10, row: 1 });
    expect(stepsOnlyAcrossEdges(route.waterPath)).toBe(true);
    expect(route.waterPath.every((tile) => tileAt(state.map, tile)?.terrain === 'ocean')).toBe(true);
    expect(bendsIn(route.waterPath)).toBe(0);
  });

  it("docks the new route's ship at the origin with empty manifests and hold", () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    expect(route.manifests).toEqual({ outbound: [], return: [] });
    expect(route.ship).toMatchObject({
      distanceAlongPathTiles: 0,
      travelDirection: 'outbound',
      dockedAt: { harbourId: homeHarbour.id, secondsUntilDeparture: gameData.vehicles.steamship.dockDurationSeconds },
      cargo: {},
      position: { column: 4, row: 1 },
    });
  });

  it('refuses a building that is not a harbour', () => {
    const { state, homeHarbour } = twoHarbours();
    const depot = buildAt(state, 'depot', 12, 3);
    expect(create(state, homeHarbour, depot)).toEqual({ succeeded: false, refusal: { reason: 'notAHarbour' } });
  });

  it('refuses harbours on the same island', () => {
    const { state, homeHarbour } = twoHarbours();
    const secondHomeHarbour = buildAt(state, 'harbour', 3, 2);
    expect(create(state, homeHarbour, secondHomeHarbour)).toEqual({
      succeeded: false,
      refusal: { reason: 'harboursOnSameIsland' },
    });
  });

  it('refuses a second route between the same two harbours, either way round', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    createdRoute(state, homeHarbour, ironHarbour);
    expect(create(state, ironHarbour, homeHarbour)).toEqual({
      succeeded: false,
      refusal: { reason: 'seaRouteAlreadyExists' },
    });
  });

  it('refuses when no ocean path joins the harbours', () => {
    // The home harbour stands on the shore of a lake enclosed by its own island.
    const state = createHandBuiltWorld(['~~~~~~~~~~', '~.....~~~~', '~.,~~.~~,~', '~.....~~.~', '~~~~~~~~~~']);
    const lakeHarbour = buildAt(state, 'harbour', 2, 2);
    const seaHarbour = buildAt(state, 'harbour', 8, 2);
    expect(create(state, lakeHarbour, seaHarbour)).toEqual({ succeeded: false, refusal: { reason: 'noSeaPath' } });
    expect(state.seaRoutes).toEqual({});
  });
});

describe('sea route manifests and removal', () => {
  it('replaces the manifest for one direction, listing each resource once', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    const result = setSeaRouteManifest(state, gameData, {
      kind: 'setSeaRouteManifest',
      seaRouteId: route.id,
      direction: 'outbound',
      resources: ['food', 'wood', 'food'],
    });
    expect(result).toEqual({ succeeded: true, createdId: null });
    expect(route.manifests).toEqual({ outbound: ['food', 'wood'], return: [] });
  });

  it('refuses to change the manifest of an unknown route', () => {
    const { state } = twoHarbours();
    const result = setSeaRouteManifest(state, gameData, {
      kind: 'setSeaRouteManifest',
      seaRouteId: 'seaRoute-9',
      direction: 'return',
      resources: [],
    });
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'seaRouteNotFound' } });
  });

  it('removes a route and its ship, and puts the cargo aboard back into store where the route began', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    route.ship.cargo = { wood: 10 };
    expect(removeSeaRoute(state, gameData, { kind: 'removeSeaRoute', seaRouteId: route.id })).toEqual({
      succeeded: true,
      createdId: null,
    });
    expect(state.seaRoutes).toEqual({});
    expect(homeHarbour.storage).toEqual({ wood: 10 });
    expect(removeSeaRoute(state, gameData, { kind: 'removeSeaRoute', seaRouteId: route.id })).toEqual({
      succeeded: false,
      refusal: { reason: 'seaRouteNotFound' },
    });
  });
});

describe('goods aboard when a route closes', () => {
  it('come back even to full stores', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    const capacity = gameData.buildings.harbour.storageCapacityPerResource;
    homeHarbour.storage = { wood: capacity };
    route.ship.cargo = { wood: 10, food: 5 };
    removeSeaRoute(state, gameData, { kind: 'removeSeaRoute', seaRouteId: route.id });
    expect(homeHarbour.storage).toEqual({ wood: capacity + 10, food: 5 });
    expect(ironHarbour.storage).toEqual({});
  });
});

describe('ships', () => {
  it("makes a round trip, carrying each direction's manifest and unloading it at the far harbour", () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    route.manifests = { outbound: ['food', 'wood'], return: ['ironOre'] };
    setStorage(homeHarbour, { food: 50, wood: 50, stone: 50 });
    setStorage(ironHarbour, { ironOre: 25 });
    runShipsUntil(state, () => route.ship.dockedAt === null);
    const capacity = gameData.vehicles.steamship.cargoCapacityUnits;
    expect(route.ship.cargo).toEqual({ food: capacity / 2, wood: capacity / 2 });
    expect(homeHarbour.storage).toEqual({ food: 50 - capacity / 2, wood: 50 - capacity / 2, stone: 50 });
    runShipsUntil(state, () => route.ship.dockedAt?.harbourId === ironHarbour.id);
    expect(route.ship.position).toEqual({ column: 10, row: 1 });
    expect(route.ship.travelDirection).toBe('return');
    expect(route.ship.cargo).toEqual({});
    expect(ironHarbour.storage).toEqual({ ironOre: 25, food: capacity / 2, wood: capacity / 2 });
    expect(state.statistics.resourcesDeliveredToStorehouses).toEqual({ food: capacity / 2, wood: capacity / 2 });
    runShipsUntil(state, () => route.ship.dockedAt === null);
    expect(route.ship.cargo).toEqual({ ironOre: 25 });
    runShipsUntil(state, () => route.ship.dockedAt?.harbourId === homeHarbour.id);
    expect(homeHarbour.storage.ironOre).toBe(25);
    expect(route.ship.travelDirection).toBe('outbound');
  });

  it('sails at steamship speed and docks for the dock duration', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    const dockTicks = gameData.vehicles.steamship.dockDurationSeconds * gameData.simulation.ticksPerSecond;
    for (let tick = 0; tick < dockTicks; tick += 1) {
      advanceShips(state, gameData);
    }
    expect(route.ship.dockedAt).toBeNull();
    for (let tick = 0; tick < gameData.simulation.ticksPerSecond * 2; tick += 1) {
      advanceShips(state, gameData);
    }
    expect(route.ship.distanceAlongPathTiles).toBeCloseTo(gameData.vehicles.steamship.speedTilesPerSecond * 2);
    expect(shipPlacement(route).heading).toEqual({ column: 1, row: 0 });
  });

  it('keeps aboard what the harbour has no room for and carries it back', () => {
    const { state, homeHarbour, ironHarbour } = twoHarbours();
    const route = createdRoute(state, homeHarbour, ironHarbour);
    route.manifests.outbound = ['wood'];
    setStorage(homeHarbour, { wood: 20 });
    setStorage(ironHarbour, { wood: gameData.buildings.harbour.storageCapacityPerResource - 5 });
    runShipsUntil(state, () => route.ship.dockedAt?.harbourId === ironHarbour.id);
    expect(route.ship.cargo).toEqual({ wood: 15 });
    runShipsUntil(state, () => route.ship.dockedAt?.harbourId === homeHarbour.id);
    expect(homeHarbour.storage).toEqual({ wood: 15 });
    expect(route.ship.cargo).toEqual({});
  });
});
