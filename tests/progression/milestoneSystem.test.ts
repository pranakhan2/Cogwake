import { describe, expect, it } from 'vitest';
import { gameData, type MilestoneId } from '../../src/game-data';
import type { GameState } from '../../src/simulation/GameState';
import { checkMilestones } from '../../src/simulation/progression/milestoneSystem';
import { isBuildingUnlocked } from '../../src/simulation/progression/unlocks';
import { build, createSmallWorld, homeIslandId, ironIslandId } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';
import { addStation, layFinishedTrack, straightRun } from '../helpers/railwayWorld';

/** A world with an iron island east of column 20, and the chain completed up to `milestoneId`. */
function worldAtMilestone(milestoneId: MilestoneId): GameState {
  const state = createSmallWorld({ oceanColumn: 20 });
  const index = gameData.milestones.findIndex((milestone) => milestone.id === milestoneId);
  state.progression.completedMilestoneIds = gameData.milestones.slice(0, index).map((milestone) => milestone.id);
  return state;
}

function check(state: GameState): void {
  checkMilestones(state, gameData);
}

/** The counted amount a goal asks for, read from the game data so the tests follow the balance. */
function required(milestoneId: MilestoneId): number {
  const condition = requireValue(gameData.milestones.find((milestone) => milestone.id === milestoneId), milestoneId).condition;
  switch (condition.kind) {
    case 'trainDeliveries':
    case 'deliveriesAroundLoop':
      return condition.deliveries;
    case 'goodsBroughtInByRoad':
    case 'goodsLandedOnIsland':
    case 'resourceStoredOnOneIsland':
      return condition.amount;
    case 'branchOrBridgeTrack':
      return condition.tiles;
    case 'stationsOnRailway':
      return condition.stations;
    default:
      return 1;
  }
}

function isCompleted(state: GameState, milestoneId: MilestoneId): boolean {
  return state.progression.completedMilestoneIds.includes(milestoneId);
}


describe('milestoneSystem', () => {
  it('the chain teaches in order: track, a train, a road, the loop, a branch or bridge, then the sea', () => {
    expect(gameData.milestones.map((milestone) => milestone.id)).toEqual([
      'firstLine',
      'ironHorse',
      'roadInland',
      'closeTheLoop',
      'reachFarther',
      'harbourBuilt',
      'setSail',
      'foothold',
      'firstPour',
    ]);
    expect(gameData.milestones.filter((milestone) => milestone.isCelebrated).map((milestone) => milestone.id)).toEqual(['closeTheLoop', 'firstPour']);
  });

  it('no goal is complete in a new world', () => {
    for (const milestone of gameData.milestones) {
      const state = worldAtMilestone(milestone.id);
      build(state, 'depot', 5, 5, { wood: 60, stone: 30, food: 20 });
      check(state);
      expect(isCompleted(state, milestone.id)).toBe(false);
    }
  });

  it('First line: two finished stations on the home railway', () => {
    const state = worldAtMilestone('firstLine');
    layFinishedTrack(state, straightRun({ column: 2, row: 8 }, { column: 14, row: 8 }));
    addStation(state, { column: 4, row: 8 });
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 1, required: 2 });
    addStation(state, { column: 12, row: 8 });
    check(state);
    expect(isCompleted(state, 'firstLine')).toBe(true);
  });

  it('Iron horse: trains deliver the goods or passengers it asks for while it is the goal', () => {
    const state = worldAtMilestone('ironHorse');
    const asked = required('ironHorse');
    state.statistics.cargoUnitsDeliveredByTrain = 10;
    state.progression.countsWhenMilestoneBegan.cargoUnitsDeliveredByTrain = 10;
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 0, required: asked });
    state.statistics.cargoUnitsDeliveredByTrain = 10 + asked - 2;
    state.statistics.passengersCarriedByTrain = 1;
    check(state);
    expect(isCompleted(state, 'ironHorse')).toBe(false);
    state.statistics.passengersCarriedByTrain = 2;
    check(state);
    expect(isCompleted(state, 'ironHorse')).toBe(true);
  });

  it('Road inland: carts bring in the goods it asks for that only a road puts within reach', () => {
    const state = worldAtMilestone('roadInland');
    state.statistics.resourcesDeliveredToStorehouses = { wood: 50 };
    check(state);
    expect(isCompleted(state, 'roadInland')).toBe(false);
    state.statistics.goodsBroughtInByRoad = required('roadInland');
    check(state);
    expect(isCompleted(state, 'roadInland')).toBe(true);
  });

  it('Close the loop: the deliveries it asks for, on a railway whose main line is a loop', () => {
    const state = worldAtMilestone('closeTheLoop');
    state.statistics.cargoUnitsDeliveredByTrain = 100;
    state.statistics.trainDeliveriesAroundLoops = required('closeTheLoop') - 1;
    check(state);
    expect(isCompleted(state, 'closeTheLoop')).toBe(false);
    state.statistics.trainDeliveriesAroundLoops = required('closeTheLoop');
    check(state);
    expect(isCompleted(state, 'closeTheLoop')).toBe(true);
  });

  it('Reach farther: the tiles of branch or bridge track it asks for, which unlocks the harbour', () => {
    const state = worldAtMilestone('reachFarther');
    expect(isBuildingUnlocked(state, gameData, 'harbour')).toBe(false);
    state.statistics.branchAndBridgeTrackTilesBuilt = required('reachFarther');
    check(state);
    expect(isCompleted(state, 'reachFarther')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'harbour')).toBe(true);
  });

  it('Harbour built: a finished harbour on the home island', () => {
    const state = worldAtMilestone('harbourBuilt');
    build(state, 'harbour', 25, 5);
    check(state);
    expect(isCompleted(state, 'harbourBuilt')).toBe(false);
    build(state, 'harbour', 19, 5);
    check(state);
    expect(isCompleted(state, 'harbourBuilt')).toBe(true);
  });

  it('Set sail: ships land the goods it asks for on the iron island, which unlocks the iron mine', () => {
    const state = worldAtMilestone('setSail');
    state.statistics.goodsLandedByShipsByIslandId = { [homeIslandId]: 100, [ironIslandId]: required('setSail') - 1 };
    check(state);
    expect(isCompleted(state, 'setSail')).toBe(false);
    state.statistics.goodsLandedByShipsByIslandId[ironIslandId] = required('setSail');
    check(state);
    expect(isCompleted(state, 'setSail')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'ironMine')).toBe(true);
  });

  it('counted milestones count only what happens while they are current', () => {
    const state = worldAtMilestone('roadInland');
    const loopAsks = required('closeTheLoop');
    state.statistics.goodsBroughtInByRoad = required('roadInland');
    state.statistics.trainDeliveriesAroundLoops = 100;
    check(state);
    expect(isCompleted(state, 'roadInland')).toBe(true);
    // The 100 loop deliveries made while Road inland was showing do not count towards Close the loop.
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 0, required: loopAsks });
    state.statistics.trainDeliveriesAroundLoops = 100 + loopAsks - 1;
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: loopAsks - 1, required: loopAsks });
  });

  it('the railway and roads need no unlocking; the quarry is open from the start for their stone', () => {
    const state = worldAtMilestone('firstLine');
    expect(isBuildingUnlocked(state, gameData, 'quarry')).toBe(true);
    expect(isBuildingUnlocked(state, gameData, 'harbour')).toBe(false);
  });

  it('Foothold: an iron mine on the iron island completes a production cycle', () => {
    const state = worldAtMilestone('foothold');
    const homeMine = build(state, 'ironMine', 5, 5);
    const ironMine = build(state, 'ironMine', 25, 5);
    requireValue(homeMine.production, 'production').completedCycles = 3;
    check(state);
    expect(isCompleted(state, 'foothold')).toBe(false);
    requireValue(ironMine.production, 'production').completedCycles = 1;
    check(state);
    expect(isCompleted(state, 'foothold')).toBe(true);
  });

  it('First pour: the iron it asks for stored on one island, not spread over two', () => {
    const state = worldAtMilestone('firstPour');
    const asked = required('firstPour');
    const homeDepot = build(state, 'depot', 5, 5, { iron: asked - 1 });
    build(state, 'harbour', 25, 5, { iron: asked - 1 });
    check(state);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: asked - 1, required: asked });
    homeDepot.storage = { iron: asked };
    check(state);
    expect(isCompleted(state, 'firstPour')).toBe(true);
  });

  it('one milestone completes per tick at most, and progress moves on to the next at once', () => {
    const state = worldAtMilestone('ironHorse');
    const roadAsks = required('roadInland');
    state.statistics.cargoUnitsDeliveredByTrain = required('ironHorse');
    state.statistics.goodsBroughtInByRoad = roadAsks + 2;
    check(state);
    expect(state.progression.completedMilestoneIds).toEqual(['firstLine', 'ironHorse']);
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: 0, required: roadAsks });
    state.statistics.goodsBroughtInByRoad = 2 * roadAsks + 2;
    check(state);
    expect(state.progression.completedMilestoneIds).toEqual(['firstLine', 'ironHorse', 'roadInland']);
  });

  it('shows progress capped at the amount required', () => {
    const state = worldAtMilestone('foothold');
    requireValue(build(state, 'ironMine', 25, 5).production, 'production').completedCycles = 1;
    build(state, 'depot', 5, 5, { iron: required('firstPour') + 10 });
    check(state);
    // Foothold is reached, and more iron than First pour asks for, already stored, shows as just enough.
    expect(state.progression.currentMilestoneProgress).toEqual({ achieved: required('firstPour'), required: required('firstPour') });
  });

  it('shows no progress once the whole chain is complete', () => {
    const state = worldAtMilestone('firstPour');
    build(state, 'depot', 5, 5, { iron: required('firstPour') });
    check(state);
    expect(isCompleted(state, 'firstPour')).toBe(true);
    expect(state.progression.currentMilestoneProgress).toBeNull();
    check(state);
    expect(state.progression.currentMilestoneProgress).toBeNull();
  });
});
