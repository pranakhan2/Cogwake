// Airships (GAME_DESIGN.md section 8, "Airships"): the same routes, manifests
// and cargo as steamships, between airship docks instead of harbours. They
// fly straight over whatever lies between, are paid for when the route opens
// and paid back when it closes, and carry less and dock longer than a ship.

import { describe, expect, it } from 'vitest';
import { gameData, type ResourceAmounts } from '../../src/game-data';
import { demolishBuilding } from '../../src/simulation/commands/demolishBuilding';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import type { Building, GameState, SeaRoute } from '../../src/simulation/GameState';
import { landingPlaceOn } from '../../src/simulation/population/settlementSystem';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { straightAirPath } from '../../src/simulation/shipping/airPath';
import { createSeaRoute } from '../../src/simulation/shipping/createSeaRoute';
import { removeSeaRoute } from '../../src/simulation/shipping/removeSeaRoute';
import { advanceShips } from '../../src/simulation/shipping/shipSystem';
import { requireValue } from '../helpers/testWorld';
import { buildAt, createHandBuiltWorld } from './handBuiltWorld';

// Rock on both islands and a strait between: nothing an airship minds.
const archipelago = ['~~~~~~~~~~~~~~~', '~..,~~~~~~~,..~', '~r.,~~~~~~~,rr~', '~...~~~~~~~...~', '~~~~~~~~~~~~~~~'];
const { airship, steamship } = gameData.vehicles;
const airshipCost: ResourceAmounts = airship.cost;

function twoDocks(stored: ResourceAmounts = airshipCost) {
  const state = createHandBuiltWorld(archipelago);
  const home = buildAt(state, 'airshipDock', 2, 1);
  const far = buildAt(state, 'airshipDock', 12, 3);
  home.storage = { ...stored };
  return { state, home, far };
}

function open(state: GameState, origin: Building, destination: Building) {
  return createSeaRoute(state, gameData, { kind: 'createSeaRoute', originHarbourId: origin.id, destinationHarbourId: destination.id });
}

function openedRoute(state: GameState, origin: Building, destination: Building): SeaRoute {
  const result = open(state, origin, destination);
  return requireValue(result.succeeded ? state.seaRoutes[result.createdId ?? ''] : null, 'air route');
}

function secondsUntil(state: GameState, isDone: () => boolean): number {
  const { ticksPerSecond } = gameData.simulation;
  for (let tick = 0; tick < 200 * ticksPerSecond; tick += 1) {
    if (isDone()) {
      return tick / ticksPerSecond;
    }
    advanceShips(state, gameData);
  }
  throw new Error('The airship did not get there in time');
}

describe('an air route', () => {
  it('runs straight from dock to dock in steps about a tile long', () => {
    const { state, home, far } = twoDocks();
    const path = openedRoute(state, home, far).waterPath;
    expect(path[0]).toEqual(home.tile);
    expect(path[path.length - 1]).toEqual(far.tile);
    const middle = path[(path.length - 1) / 2];
    expect(middle?.column).toBeCloseTo(7);
    expect(middle?.row).toBeCloseTo(2);
    const stepLength = Math.hypot(far.tile.column - home.tile.column, far.tile.row - home.tile.row) / (path.length - 1);
    expect(stepLength).toBeGreaterThan(0.9);
    expect(stepLength).toBeLessThan(1.1);
  });

  it('has a step to fly even between neighbours', () => {
    expect(straightAirPath({ column: 3, row: 3 }, { column: 3, row: 3 })).toHaveLength(2);
  });

  it("builds its airship from the origin island's stores, and says what is missing", () => {
    const { state, home, far } = twoDocks({ ...airshipCost, brass: 3 });
    expect(open(state, home, far)).toEqual({ succeeded: false, refusal: { reason: 'cannotAfford', missingResources: { brass: (airshipCost.brass ?? 0) - 3 } } });
    expect(state.seaRoutes).toEqual({});
    home.storage = { ...airshipCost, food: 5 };
    openedRoute(state, home, far);
    expect(islandStorageTotals(state, gameData, home.islandId)).toMatchObject({ food: 5 });
    expect(home.storage.brass ?? 0).toBe(0);
  });

  it('gives the whole airship back when it closes', () => {
    const { state, home, far } = twoDocks();
    const route = openedRoute(state, home, far);
    expect(removeSeaRoute(state, gameData, { kind: 'removeSeaRoute', seaRouteId: route.id }).succeeded).toBe(true);
    expect(islandStorageTotals(state, gameData, home.islandId)).toEqual(airshipCost);
  });

  it('gives back the goods aboard as well, with the airship', () => {
    const { state, home, far } = twoDocks();
    const route = openedRoute(state, home, far);
    route.ship.cargo = { food: 7, brass: 2 };
    removeSeaRoute(state, gameData, { kind: 'removeSeaRoute', seaRouteId: route.id });
    expect(islandStorageTotals(state, gameData, home.islandId)).toEqual({ ...airshipCost, food: 7, brass: (airshipCost.brass ?? 0) + 2 });
  });

  it('joins docks only to docks and harbours only to harbours', () => {
    const { state, home } = twoDocks();
    const harbour = buildAt(state, 'harbour', 11, 1);
    expect(open(state, home, harbour)).toEqual({ succeeded: false, refusal: { reason: 'notAHarbour' } });
    expect(open(state, harbour, home)).toEqual({ succeeded: false, refusal: { reason: 'notAHarbour' } });
  });

  it('keeps its docks standing while the airship calls there', () => {
    const { state, home, far } = twoDocks();
    openedRoute(state, home, far);
    expect(demolishBuilding(state, gameData, { kind: 'demolishBuilding', buildingId: far.id })).toEqual({ succeeded: false, refusal: { reason: 'harbourServesSeaRoute' } });
  });
});

describe('an airship', () => {
  it('docks longer than a ship, takes a smaller hold and lands it on the other island', () => {
    const { state, home, far } = twoDocks({ ...airshipCost, food: 90 });
    const route = openedRoute(state, home, far);
    route.manifests.outbound = ['food'];
    expect(airship.dockDurationSeconds).toBeGreaterThan(steamship.dockDurationSeconds);
    expect(airship.cargoCapacityUnits).toBeLessThan(steamship.cargoCapacityUnits);
    expect(secondsUntil(state, () => route.ship.dockedAt === null)).toBeCloseTo(airship.dockDurationSeconds, 0);
    expect(route.ship.cargo).toEqual({ food: airship.cargoCapacityUnits });
    const flightSeconds = secondsUntil(state, () => route.ship.dockedAt?.harbourId === far.id);
    expect(flightSeconds).toBeCloseTo((route.waterPath.length - 1) / airship.speedTilesPerSecond, 0);
    expect(far.storage).toEqual({ food: airship.cargoCapacityUnits });
  });

  it('is flying again after a save made in mid-air', () => {
    const { state, home, far } = twoDocks();
    const route = openedRoute(state, home, far);
    secondsUntil(state, () => route.ship.distanceAlongPathTiles > 2);
    const loaded = loadGameFromJson(saveGameToJson(state), gameData);
    const reloaded = requireValue(loaded.loaded ? loaded.state : null, 'loaded game');
    expect(reloaded.seaRoutes[route.id]).toEqual(route);
  });
});

describe('an airship with aether to burn', () => {
  const fuel = requireValue(airship.quickeningFuel, 'the airship goes quicker for something');
  const flightSecondsOver = (route: SeaRoute, hurry: number) => (route.waterPath.length - 1) / (airship.speedTilesPerSecond * (1 + hurry));

  /** Flies out and back once, returning the seconds in the air each way. */
  function flyRoundTrip(state: GameState, route: SeaRoute): number[] {
    return [0, 1].map(() => {
      secondsUntil(state, () => route.ship.dockedAt === null);
      return secondsUntil(state, () => route.ship.dockedAt !== null);
    });
  }

  it('goes a quarter quicker out and back on one crystal, then at its usual speed when there are no more', () => {
    const { state, home, far } = twoDocks({ ...airshipCost, aether: 1 });
    const route = openedRoute(state, home, far);
    const [out = 0, back = 0] = flyRoundTrip(state, route);
    expect(fuel).toEqual({ perRoundTrip: { aether: 1 }, hurry: 0.25 });
    expect(out).toBeCloseTo(flightSecondsOver(route, fuel.hurry), 0);
    expect(back).toBeCloseTo(flightSecondsOver(route, fuel.hurry), 0);
    expect(islandStorageTotals(state, gameData, home.islandId).aether ?? 0).toBe(0);
    const [slowOut = 0] = flyRoundTrip(state, route);
    expect(slowOut).toBeCloseTo(flightSecondsOver(route, 0), 0);
  });

  it('takes aether from any store on the island it set out from first, and none from the other end', () => {
    const { state, home, far } = twoDocks();
    const route = openedRoute(state, home, far);
    far.storage = { aether: 5 };
    secondsUntil(state, () => route.ship.dockedAt === null);
    expect(route.ship.burnsFuel).toBeUndefined();
    const depot = buildAt(state, 'depot', 3, 2);
    depot.storage = { aether: 2 };
    secondsUntil(state, () => route.ship.dockedAt?.harbourId === far.id);
    secondsUntil(state, () => route.ship.dockedAt?.harbourId === home.id);
    secondsUntil(state, () => route.ship.dockedAt === null);
    expect(route.ship.burnsFuel).toBe(true);
    expect(depot.storage).toEqual({ aether: 1 });
    expect(far.storage).toEqual({ aether: 5 });
  });

  it('gives back the crystal of a trip broken off, but not of one flown', () => {
    const broken = twoDocks({ ...airshipCost, aether: 1 });
    const route = openedRoute(broken.state, broken.home, broken.far);
    secondsUntil(broken.state, () => route.ship.distanceAlongPathTiles > 2);
    removeSeaRoute(broken.state, gameData, { kind: 'removeSeaRoute', seaRouteId: route.id });
    expect(islandStorageTotals(broken.state, gameData, broken.home.islandId)).toEqual({ ...airshipCost, aether: 1 });

    const flown = twoDocks({ ...airshipCost, aether: 1 });
    const flownRoute = openedRoute(flown.state, flown.home, flown.far);
    flyRoundTrip(flown.state, flownRoute);
    removeSeaRoute(flown.state, gameData, { kind: 'removeSeaRoute', seaRouteId: flownRoute.id });
    expect(islandStorageTotals(flown.state, gameData, flown.home.islandId)).toEqual(airshipCost);
  });

  it('is still burning it after a save made in mid-air', () => {
    const { state, home, far } = twoDocks({ ...airshipCost, aether: 1 });
    const route = openedRoute(state, home, far);
    secondsUntil(state, () => route.ship.distanceAlongPathTiles > 2);
    const loaded = loadGameFromJson(saveGameToJson(state), gameData);
    expect(loaded.loaded ? loaded.state.seaRoutes[route.id]?.ship.burnsFuel : null).toBe(true);
  });
});

describe('an airship dock', () => {
  it('may be paid for by another island, as a harbour may, and is where settlers land', () => {
    const state = createHandBuiltWorld(archipelago);
    state.progression.completedMilestoneIds = gameData.milestones.map((milestone) => milestone.id);
    const depot = buildAt(state, 'depot', 2, 1);
    depot.storage = { ...gameData.buildings.airshipDock.constructionCost };
    const result = placeBuilding(state, gameData, { kind: 'placeBuilding', buildingKind: 'airshipDock', tile: { column: 12, row: 3 } });
    expect(result.succeeded).toBe(true);
    expect(depot.storage).toEqual({});
    const dock = requireValue(Object.values(state.buildings).find((building) => building.kind === 'airshipDock'), 'the dock');
    expect(landingPlaceOn(state, gameData, dock.islandId)).toBeNull();
    dock.construction = null;
    expect(landingPlaceOn(state, gameData, dock.islandId)).toBe(dock);
  });

  it('opens with the town clock', () => {
    const townClock = gameData.milestones.find((milestone) => milestone.id === 'townClock');
    expect(townClock?.unlocksBuildings).toContain('airshipDock');
  });
});
