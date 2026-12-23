// The town clock: those who live within hearing of a finished one work a
// tenth quicker, fed or hungry, and an island has room for one.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { demolishBuilding } from '../../src/simulation/commands/demolishBuilding';
import { findPlacementRefusal } from '../../src/simulation/commands/placementRules';
import { homesHearing } from '../../src/simulation/economy/landmarks';
import { advanceProduction, workSpeedOf } from '../../src/simulation/economy/productionSystem';
import type { Building, GameState, Worker } from '../../src/simulation/GameState';
import { companyCrewWorkPerSecond } from '../../src/simulation/economy/constructionSystem';
import { advanceRebuilding, rebuildCost } from '../../src/simulation/economy/rebuilding';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import { rebuildBuilding } from '../../src/simulation/commands/rebuildBuilding';
import { build, createSmallWorld, putAtWork, residentsOf, runTicks, ticksIn } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const { hearingTiles, workHurry } = requireValue(gameData.buildings.clockTower.landmark, 'the clock as a landmark');
const homeColumn = 12;
const row = 5;

function worldWithHome(isFed = true): { state: GameState; home: Building; resident: Worker } {
  const state = createSmallWorld();
  const home = build(state, 'cottage', homeColumn, row);
  requireValue(home.housing, 'housing').residentsAreFed = isFed;
  return { state, home, resident: requireValue(residentsOf(state, home)[0], 'resident') };
}

const aetherHearingTiles = requireValue(gameData.buildings.aetherClock.landmark, 'the aether clock as a landmark').hearingTiles;

describe('the aether lamp', () => {
  function worldWithAClock() {
    const { state, resident } = worldWithHome();
    const depot = build(state, 'depot', homeColumn - 2, row, { aether: 12 });
    const tower = build(state, 'clockTower', homeColumn + aetherHearingTiles, row);
    const fit = () => rebuildBuilding(state, gameData, { kind: 'rebuildBuilding', buildingId: tower.id, buildingKind: 'aetherClock' });
    return { state, resident, depot, tower, fit };
  }

  it('opens with the crystal brought home', () => {
    const { state, fit } = worldWithAClock();
    expect(fit()).toEqual({ succeeded: false, refusal: { reason: 'buildingLocked' } });
    state.progression.completedMilestoneIds.push('crystalHome');
    expect(fit().succeeded).toBe(true);
  });

  it('costs aether and nothing else, and carries the clock farther once it is up, never stopping it meanwhile', () => {
    const { state, resident, tower, fit } = worldWithAClock();
    state.progression.completedMilestoneIds.push('crystalHome');
    const cost = rebuildCost(gameData, 'clockTower', 'aetherClock');
    expect(Object.keys(cost)).toEqual(['aether']);
    fit();
    expect(islandStorageTotals(state, gameData, tower.islandId).aether).toBe(12 - (cost.aether ?? 0));
    expect(workSpeedOf(state, gameData, resident)).toBe(1);
    const workSeconds = gameData.buildings.aetherClock.constructionWorkSeconds - gameData.buildings.clockTower.constructionWorkSeconds;
    runTicks(state, ticksIn(workSeconds / companyCrewWorkPerSecond(state, gameData, tower.islandId) + 1), [advanceRebuilding]);
    expect(state.buildings[tower.id]?.kind).toBe('aetherClock');
    expect(workSpeedOf(state, gameData, resident)).toBeCloseTo(1 + workHurry);
  });

  it('comes back in full with the tower, lamp up or still going up', () => {
    const { state, tower, fit } = worldWithAClock();
    state.progression.completedMilestoneIds.push('crystalHome');
    fit();
    demolishBuilding(state, gameData, { kind: 'demolishBuilding', buildingId: tower.id });
    const { bricks, brass } = gameData.buildings.clockTower.constructionCost;
    expect(islandStorageTotals(state, gameData, tower.islandId)).toEqual({ aether: 12, bricks, brass });
  });

  it('leaves the island with one clock: no plain one beside it, and none with a lamp beside a plain one', () => {
    const state = createSmallWorld();
    build(state, 'depot', 3, row, { bricks: 60, brass: 60, aether: 60 });
    state.progression.completedMilestoneIds = gameData.milestones.map((milestone) => milestone.id);
    const refusalOf = (kind: 'clockTower' | 'aetherClock') => findPlacementRefusal(state, gameData, kind, { column: 10, row })?.reason ?? null;
    expect(refusalOf('aetherClock')).toBeNull();
    const tower = build(state, 'clockTower', 8, row);
    expect(refusalOf('aetherClock')).toBe('islandHasOneAlready');
    state.buildings[tower.id] = { ...tower, kind: 'aetherClock' };
    expect(refusalOf('clockTower')).toBe('islandHasOneAlready');
  });
});

describe('the town clock', () => {
  it('quickens the work of those who live within hearing, and of nobody else', () => {
    const near = worldWithHome();
    const tower = build(near.state, 'clockTower', homeColumn + hearingTiles, row);
    expect(workSpeedOf(near.state, gameData, near.resident)).toBeCloseTo(1 + workHurry);
    expect(homesHearing(near.state, gameData, tower)).toEqual([near.home]);

    const far = worldWithHome();
    build(far.state, 'clockTower', homeColumn + hearingTiles + 1, row);
    expect(workSpeedOf(far.state, gameData, far.resident)).toBe(1);
  });

  it('says nothing until it is finished', () => {
    const { state, resident } = worldWithHome();
    build(state, 'clockTower', homeColumn + 2, row).construction = { workDoneSeconds: 0, workRequiredSeconds: 1, builderWorkerIds: [] };
    expect(workSpeedOf(state, gameData, resident)).toBe(1);
  });

  it('does not feed anyone: the hungry work a tenth quicker than hungry', () => {
    const { state, resident } = worldWithHome(false);
    build(state, 'clockTower', homeColumn + 2, row);
    expect(workSpeedOf(state, gameData, resident)).toBeCloseTo(gameData.workers.hungryWorkSpeedFactor * (1 + workHurry));
  });

  it('is no better for being two', () => {
    const { state, resident } = worldWithHome();
    build(state, 'clockTower', homeColumn + 2, row);
    build(state, 'clockTower', homeColumn - 2, row);
    expect(workSpeedOf(state, gameData, resident)).toBeCloseTo(1 + workHurry);
  });

  it('shows in what a fully staffed works gets done', () => {
    const { state, home } = worldWithHome();
    build(state, 'clockTower', homeColumn + 2, row);
    const camp = build(state, 'lumberCamp', homeColumn + 4, row);
    const posts = gameData.buildings.lumberCamp.workerPosts;
    const crew = residentsOf(state, home).slice(0, posts);
    expect(crew).toHaveLength(posts);
    crew.forEach((worker) => putAtWork(worker, camp));
    const seconds = 5;
    runTicks(state, ticksIn(seconds), [advanceProduction]);
    expect(requireValue(camp.production, 'production').progressSeconds).toBeCloseTo(seconds * (1 + workHurry));
  });

  it('is one to an island, from the day its site is marked out until it is taken down', () => {
    const state = createSmallWorld({ oceanColumn: 25 });
    build(state, 'depot', 3, row, { bricks: 60, brass: 60 });
    build(state, 'depot', 30, row, { bricks: 60, brass: 60 });
    state.progression.completedMilestoneIds = gameData.milestones.map((milestone) => milestone.id);
    const refusalAt = (column: number) => findPlacementRefusal(state, gameData, 'clockTower', { column, row })?.reason ?? null;
    expect(refusalAt(10)).toBeNull();
    const tower = build(state, 'clockTower', 8, row);
    tower.construction = { workDoneSeconds: 0, workRequiredSeconds: 1, builderWorkerIds: [] };
    expect(refusalAt(10)).toBe('islandHasOneAlready');
    expect(refusalAt(33)).toBeNull();
    expect(demolishBuilding(state, gameData, { kind: 'demolishBuilding', buildingId: tower.id }).succeeded).toBe(true);
    expect(refusalAt(10)).toBeNull();
  });
});
