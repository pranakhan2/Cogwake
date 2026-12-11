// The population overview's figures and the construction site report, as
// the player reads them (GAME_DESIGN section 13): who works, builds or is
// idle, who is fed, what is still to come, how a site is getting on, and the
// hitches that the overview offers a one-tap step for.

import { describe, expect, it } from 'vitest';
import { skippedUntilInterfacePort } from '../helpers/skipReasons';
import { gameData } from '../../src/game-data';
import { populationSignals } from '../../src/interface/guidance/populationAdvice';
import { siteReportOf } from '../../src/interface/queries/construction';
import {
  islandsWithPeopleOrBuildings,
  populationFiguresOf,
  postsBeyondHands,
} from '../../src/interface/queries/population';
import { openConstructionSite } from '../../src/simulation/economy/constructBuilding';
import type { GameState } from '../../src/simulation/GameState';
import { joinBuildingCrew } from '../../src/simulation/population/buildingCrews';
import { build, createSmallWorld, employ, homeIslandId, ironIslandId, residentsOf } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const cottageBeds = gameData.buildings.cottage.housing?.residentCount ?? 0;
const lumberCampPosts = gameData.buildings.lumberCamp.workerPosts;

/** A depot with food and a full cottage beside it. */
function settledWorld(): { state: GameState; residents: ReturnType<typeof residentsOf> } {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { food: 20 });
  const cottage = build(state, 'cottage', 4, 4);
  return { state, residents: residentsOf(state, cottage) };
}

describe.skip(skippedUntilInterfacePort('population figures'), () => {
  it('builders count as building, not as employed or jobless', () => {
    const { state, residents } = settledWorld();
    const camp = build(state, 'lumberCamp', 6, 4);
    const site = openConstructionSite(state, gameData, 'quarry', { column: 6, row: 6 });
    const [worker, builder] = residents;
    employ(requireValue(worker, 'worker'), camp);
    joinBuildingCrew(requireValue(builder, 'builder'), site);
    const figures = populationFiguresOf(state, gameData, homeIslandId);
    expect(figures.housed).toBe(cottageBeds);
    expect(figures.employed).toBe(1);
    expect(figures.building).toBe(1);
    expect(figures.joblessNoFreePosts + figures.joblessNothingInReach).toBe(cottageBeds - 2);
  });

  it('workers with every post on the island taken are jobless for want of posts', () => {
    const { state } = settledWorld();
    const figures = populationFiguresOf(state, gameData, homeIslandId);
    expect(figures.joblessNoFreePosts).toBe(cottageBeds);
    expect(figures.joblessNothingInReach).toBe(0);
  });

  it('residents of a cottage whose residents are not fed count as hungry', () => {
    const { state } = settledWorld();
    const cottage = requireValue(Object.values(state.buildings).find((building) => building.kind === 'cottage'), 'cottage');
    if (cottage.housing !== null) {
      cottage.housing.residentsAreFed = false;
    }
    const figures = populationFiguresOf(state, gameData, homeIslandId);
    expect(figures.hungry).toBe(cottageBeds);
    expect(figures.fed).toBe(0);
  });

  it('posts and beds still being built count as to come, and spare beds as hands on the way', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { food: 20 });
    build(state, 'lumberCamp', 6, 4);
    openConstructionSite(state, gameData, 'quarry', { column: 6, row: 6 });
    openConstructionSite(state, gameData, 'cottage', { column: 4, row: 6 });
    const figures = populationFiguresOf(state, gameData, homeIslandId);
    expect(figures.emptyPosts).toBe(lumberCampPosts);
    expect(figures.postsToCome).toBe(gameData.buildings.quarry.workerPosts);
    expect(figures.housingToCome).toBe(cottageBeds);
    expect(figures.sitesUnderConstruction).toBe(2);
    expect(postsBeyondHands(figures)).toBe(lumberCampPosts + gameData.buildings.quarry.workerPosts - cottageBeds);
  });

  it('spare beds and what holds settlers back show in the figures', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { food: 20 });
    build(state, 'lumberCamp', 6, 4);
    build(state, 'lumberCamp', 6, 6);
    expect(populationFiguresOf(state, gameData, homeIslandId).settlerHoldUp).toBe('noSpareBeds');
    const cottage = build(state, 'cottage', 4, 4);
    for (const leaverId of cottage.housing?.residentWorkerIds.splice(0, 2) ?? []) {
      delete state.workers[leaverId];
    }
    const figures = populationFiguresOf(state, gameData, homeIslandId);
    expect(figures.spareBeds).toBe(2);
    expect(figures.settlerHoldUp).toBeNull();
  });

  it('the overview lists only islands with people or buildings, the one being viewed first', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    expect(islandsWithPeopleOrBuildings(state, homeIslandId)).toEqual([]);
    build(state, 'depot', 2, 2);
    build(state, 'harbour', 21, 4);
    expect(islandsWithPeopleOrBuildings(state, ironIslandId)).toEqual([ironIslandId, homeIslandId]);
  });

  it('hungry residents show as a hitch with advice behind it', () => {
    const { state } = settledWorld();
    const cottage = requireValue(Object.values(state.buildings).find((building) => building.kind === 'cottage'), 'cottage');
    if (cottage.housing !== null) {
      cottage.housing.residentsAreFed = false;
    }
    const signals = populationSignals(state, gameData, populationFiguresOf(state, gameData, homeIslandId));
    const hungry = requireValue(signals.find((signal) => signal.kind === 'hungry'), 'hungry signal');
    expect(hungry.advice.text.length).toBeGreaterThan(0);
  });
});

describe.skip(skippedUntilInterfacePort('construction site report'), () => {
  it('a site with no builders is raised by the company crew alone, and more builders bring the finish nearer', () => {
    const { state, residents } = settledWorld();
    const site = openConstructionSite(state, gameData, 'quarry', { column: 6, row: 6 });
    const alone = siteReportOf(state, gameData, site);
    expect(alone.isCompanyCrewAlone).toBe(true);
    expect(alone.isPioneerCrew).toBe(false);
    expect(alone.progress).toBe(0);
    joinBuildingCrew(requireValue(residents[0], 'builder'), site);
    const withCrew = siteReportOf(state, gameData, site);
    expect(withCrew.crewSize).toBe(1);
    expect(withCrew.isCompanyCrewAlone).toBe(false);
    expect(withCrew.secondsToGo).toBeLessThan(alone.secondsToGo);
  });

  it('on an island where nobody lives, the pioneer crew builds', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    const site = openConstructionSite(state, gameData, 'harbour', { column: 21, row: 4 });
    const report = siteReportOf(state, gameData, site);
    expect(report.isPioneerCrew).toBe(true);
    expect(report.secondsToGo).toBeCloseTo(
      gameData.buildings.harbour.constructionWorkSeconds / gameData.construction.pioneerCrewWorkPerSecond,
    );
  });
});
