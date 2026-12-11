// The construction rules (GAME_DESIGN section 13): a placed building is a
// site that provides nothing until built; free workers build it, more of them
// faster up to a limit; the company crew keeps every site moving; finished
// sites hand their builders over as workers.

import { describe, expect, it } from 'vitest';
import { gameData, type BuildingKind } from '../../src/game-data';
import type { Building, GameState } from '../../src/simulation/GameState';
import { openConstructionSite } from '../../src/simulation/economy/constructBuilding';
import { advanceConstruction } from '../../src/simulation/economy/constructionSystem';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import { deliverWithinCatchments } from '../../src/simulation/economy/localDeliverySystem';
import { advanceProduction } from '../../src/simulation/economy/productionSystem';
import { advanceCommuting } from '../../src/simulation/population/commutingSystem';
import { feedCottages } from '../../src/simulation/population/foodSystem';
import { assignJobs, hasVacancy } from '../../src/simulation/population/jobAssignmentSystem';
import { Simulation } from '../../src/simulation/Simulation';
import { connectStations } from '../../src/simulation/transport/connectStations';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { build, createSmallWorld, employ, homeIslandId, putAtWork, residentsOf, runTicks, runUntil, ticksIn } from '../helpers/smallWorld';
import { findFreeTileOfTerrain, homeIsland, requireValue, testSeed } from '../helpers/testWorld';

function site(state: GameState, kind: BuildingKind, column: number, row: number): Building {
  return openConstructionSite(state, gameData, kind, { column, row });
}

function workDone(building: Building): number {
  return building.construction?.workDoneSeconds ?? Number.NaN;
}

/** Puts the worker on the site's crew, on site and mid-shift. */
function putToBuilding(state: GameState, builderSite: Building, builderIndex: number, cottage: Building): void {
  const builder = requireValue(residentsOf(state, cottage)[builderIndex], 'builder');
  builder.workplaceId = builderSite.id;
  builderSite.construction?.builderWorkerIds.push(builder.id);
  builder.activity = { kind: 'atWork', shiftSecondsRemaining: gameData.workers.shiftLengthSeconds };
  builder.position = { column: builderSite.tile.column, row: builderSite.tile.row };
}

function feedEveryone(state: GameState): void {
  for (const building of Object.values(state.buildings)) {
    if (building.housing !== null) {
      building.housing.residentsAreFed = true;
      building.housing.fedSecondsRemaining = 1000;
    }
  }
}

const standingCrew = gameData.construction.standingCrewWorkPerSecond;
const pioneerCrew = gameData.construction.pioneerCrewWorkPerSecond;

describe('construction sites', () => {
  it('a construction site provides nothing until it is complete', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 2, 2, { wood: 50 });
    const depotSite = site(state, 'depot', 4, 2);
    depotSite.storage = { stone: 30 };
    const cottageSite = site(state, 'cottage', 6, 2);
    const campSite = site(state, 'lumberCamp', 3, 3);
    expect(islandStorageTotals(state, gameData, homeIslandId)).toEqual({ wood: 50 });
    expect(cottageSite.housing?.residentWorkerIds).toEqual([]);
    expect(hasVacancy(campSite, gameData)).toBe(false);
    campSite.storage = { wood: 5 };
    deliverWithinCatchments(state, gameData);
    expect(depot.storage).toEqual({ wood: 50 });
    advanceProduction(state, gameData);
    expect(campSite.production?.completedCycles).toBe(0);
  });

  it('a station or harbour under construction cannot be linked yet', () => {
    const state = createSmallWorld();
    const finished = build(state, 'station', 3, 3);
    const rising = site(state, 'station', 12, 3);
    const result = connectStations(state, gameData, { kind: 'connectStations', fromStationId: finished.id, toStationId: rising.id });
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'stillUnderConstruction' } });
  });

  it('free workers who can reach a site join its crew; employed workers stay at their jobs', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const camp = build(state, 'lumberCamp', 7, 5);
    const [first, second] = residentsOf(state, cottage);
    employ(requireValue(first, 'first'), camp);
    employ(requireValue(second, 'second'), camp);
    const cottageSite = site(state, 'cottage', 8, 6);
    assignJobs(state, gameData);
    const residents = residentsOf(state, cottage);
    expect(residents.map((worker) => worker.workplaceId)).toEqual([camp.id, camp.id, cottageSite.id, cottageSite.id]);
    expect(cottageSite.construction?.builderWorkerIds).toEqual([residents[2]?.id, residents[3]?.id]);
  });

  it('a worker takes a free post before a place on a building crew', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const camp = build(state, 'lumberCamp', 12, 5);
    site(state, 'cottage', 6, 5);
    assignJobs(state, gameData);
    expect(residentsOf(state, cottage).slice(0, 2).map((worker) => worker.workplaceId)).toEqual([camp.id, camp.id]);
  });

  it('a site takes no more builders than mostBuildersPerSite, and none it cannot reach', () => {
    const state = createSmallWorld();
    build(state, 'cottage', 5, 5);
    build(state, 'cottage', 5, 7);
    const nearSite = site(state, 'depot', 7, 6);
    const farSite = site(state, 'depot', 30, 6);
    assignJobs(state, gameData);
    expect(nearSite.construction?.builderWorkerIds).toHaveLength(gameData.construction.mostBuildersPerSite);
    expect(farSite.construction?.builderWorkerIds).toHaveLength(0);
  });

  it('builders on site add their work to the standing crew\'s, more builders building faster up to the limit', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    build(state, 'cottage', 5, 7);
    feedEveryone(state);
    const twoBuilders = site(state, 'smelter', 7, 5);
    putToBuilding(state, twoBuilders, 0, cottage);
    putToBuilding(state, twoBuilders, 1, cottage);
    const nobody = site(state, 'smelter', 9, 5);
    runTicks(state, ticksIn(10), [advanceConstruction]);
    expect(workDone(twoBuilders)).toBeCloseTo(10 * (standingCrew + 2));
    expect(workDone(nobody)).toBeCloseTo(10 * standingCrew);
  });

  it('hungry builders build at the hungry work speed, like any other worker', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const smelterSite = site(state, 'smelter', 7, 5);
    putToBuilding(state, smelterSite, 0, cottage);
    runTicks(state, ticksIn(10), [advanceConstruction]);
    expect(workDone(smelterSite)).toBeCloseTo(10 * (standingCrew + gameData.workers.hungryWorkSpeedFactor));
  });

  it('builders keep the daily rhythm: they walk to the site, build a shift and go home to rest', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const smelterSite = site(state, 'smelter', 10, 5);
    const builder = requireValue(residentsOf(state, cottage)[0], 'builder');
    const systems = [assignJobs, advanceCommuting, advanceConstruction];
    runUntil(state, () => builder.activity.kind === 'walking', systems);
    runUntil(state, () => builder.activity.kind === 'atWork', systems);
    expect(builder.position).toEqual(smelterSite.tile);
    runUntil(state, () => builder.activity.kind === 'atHome', systems, ticksIn(gameData.workers.shiftLengthSeconds + 30));
  });

  it('a site with nobody free to build still rises at the standing crew\'s pace, so nothing is ever stuck', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const camp = build(state, 'lumberCamp', 7, 5);
    const quarry = build(state, 'quarry', 7, 6);
    for (const [index, workplace] of [camp, camp, quarry, quarry].entries()) {
      putAtWork(requireValue(residentsOf(state, cottage)[index], 'worker'), workplace);
    }
    const cottageSite = site(state, 'cottage', 9, 9);
    const secondsAlone = gameData.buildings.cottage.constructionWorkSeconds / standingCrew;
    runTicks(state, ticksIn(secondsAlone) - 1, [assignJobs, advanceConstruction]);
    expect(cottageSite.construction).not.toBeNull();
    runTicks(state, 1, [assignJobs, advanceConstruction]);
    expect(cottageSite.construction).toBeNull();
  });

  it('on an island where nobody lives yet, the pioneer crew raises sites briskly', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    const ironSite = site(state, 'harbour', 25, 5);
    runTicks(state, ticksIn(10), [advanceConstruction]);
    expect(workDone(ironSite)).toBeCloseTo(10 * pioneerCrew);
  });

  it('the first cottage of a new game is finished within a quarter of a minute', () => {
    const state = createNewGame(testSeed);
    state.progression.completedMilestoneIds = [];
    const simulation = new Simulation(state);
    const result = simulation.submit({ kind: 'placeBuilding', buildingKind: 'cottage', tile: findFreeTileOfTerrain(state, homeIsland(state), 'grass') });
    const cottage = requireValue(result.succeeded && result.createdId ? state.buildings[result.createdId] : null, 'cottage');
    simulation.advance(1);
    for (let second = 1; second < 15 && cottage.construction !== null; second += 1) {
      simulation.advance(1);
    }
    expect(cottage.construction).toBeNull();
    expect(cottage.housing?.residentWorkerIds).toHaveLength(gameData.buildings.cottage.housing?.residentCount ?? -1);
  });

  it('when a site is finished its builders stay on as its workers as far as it has posts, and the rest are let go', () => {
    const state = createSmallWorld();
    const cottage = build(state, 'cottage', 5, 5);
    const campSite = site(state, 'lumberCamp', 7, 5);
    for (const index of [0, 1, 2]) {
      putToBuilding(state, campSite, index, cottage);
    }
    const [first, second, third] = residentsOf(state, cottage);
    requireValue(campSite.construction, 'construction').workDoneSeconds = gameData.buildings.lumberCamp.constructionWorkSeconds;
    advanceConstruction(state, gameData);
    expect(campSite.construction).toBeNull();
    expect(campSite.assignedWorkerIds).toEqual([first?.id, second?.id]);
    expect(first?.activity.kind).toBe('atWork');
    expect(third?.workplaceId).toBeNull();
    expect(third?.activity).toEqual({ kind: 'idle' });
  });

  it('a finished cottage\'s residents move in, and their pantry starts filling', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { food: 20 });
    const cottageSite = site(state, 'cottage', 4, 4);
    feedCottages(state, gameData);
    expect(cottageSite.storage).toEqual({});
    requireValue(cottageSite.construction, 'construction').workDoneSeconds = gameData.buildings.cottage.constructionWorkSeconds;
    advanceConstruction(state, gameData);
    feedCottages(state, gameData);
    expect(cottageSite.housing?.residentWorkerIds).toHaveLength(gameData.buildings.cottage.housing?.residentCount ?? -1);
    expect(cottageSite.storage.food).toBeGreaterThan(0);
  });

  it('bigger buildings take longer to build', () => {
    const work = (kind: BuildingKind) => gameData.buildings[kind].constructionWorkSeconds;
    expect(work('station')).toBeLessThan(work('cottage'));
    expect(work('cottage')).toBeLessThan(work('depot'));
    expect(work('depot')).toBeLessThan(work('smelter'));
  });
});
