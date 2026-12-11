// Development only. Turns the showcase's buildings (all but the home depot)
// into construction sites, so every kind can be seen going up: held at a
// chosen share of the work, staggered through every stage side by side, or
// run from nothing to finished over and over, tick by tick as the
// simulation would. Sites get different numbers of
// builders standing on them, from three down to none, so a quiet site can be
// seen beside busy ones.

import type { Building, BuildingId, GameState, Worker, WorkerId } from '../../simulation';

/** Work each showcase site needs; real sites take their kind's figure from the game data. */
const showcaseWorkRequiredSeconds = 20;
/** Builders on the first, second, third ... site, repeating: some busy, one quiet. */
const buildersPerSite = [3, 2, 1, 0, 2, 3, 1, 2];
/** After a run finishes, the finished buildings stand this long before work starts again. */
const finishedPauseSeconds = 4;

export class ShowcaseConstruction {
  /** Each site's builders, kept so the same crew returns whenever work starts again. */
  private readonly crewOf = new Map<BuildingId, readonly WorkerId[]>();
  private runSeconds: number | null = null;
  private secondsIntoRun = 0;

  /** Makes the first `siteCount` buildings after the home depot construction sites, each with its crew. */
  constructor(private readonly state: GameState, siteCount = Infinity) {
    Object.values(state.buildings).slice(1, 1 + siteCount).forEach((building, siteNumber) => {
      const builderCount = buildersPerSite[siteNumber % buildersPerSite.length] ?? 0;
      this.crewOf.set(building.id, Array.from({ length: builderCount }, () => addBuilder(state, building).id));
    });
  }

  /** Stops any run and holds every site at this share of its work done; at 1 they are finished. */
  hold(shareDone: number): void {
    this.runSeconds = null;
    this.setShareDone(() => shareDone);
  }

  /** Stops any run and holds the sites at these shares of their work done in turn, so the stages stand side by side. */
  holdStaggered(sharesDone: readonly number[]): void {
    this.runSeconds = null;
    this.setShareDone((siteNumber) => sharesDone[siteNumber % sharesDone.length] ?? 0);
  }

  /** Runs every site from nothing to finished in `seconds`, then pauses and starts again. */
  run(seconds: number): void {
    this.runSeconds = seconds;
    this.secondsIntoRun = 0;
    this.setShareDone(() => 0);
  }

  /** Moves a run on by one simulation tick. */
  tick(tickSeconds: number): void {
    if (this.runSeconds === null) {
      return;
    }
    this.secondsIntoRun += tickSeconds;
    if (this.secondsIntoRun >= this.runSeconds + finishedPauseSeconds) {
      this.secondsIntoRun = 0;
    }
    const shareDone = Math.min(this.secondsIntoRun / this.runSeconds, 1);
    this.setShareDone(() => shareDone);
  }

  private setShareDone(shareDoneAtSite: (siteNumber: number) => number): void {
    let siteNumber = 0;
    for (const [buildingId, crew] of this.crewOf) {
      const building = this.state.buildings[buildingId];
      const shareDone = shareDoneAtSite(siteNumber);
      siteNumber += 1;
      if (building === undefined) {
        continue;
      }
      if (shareDone >= 1) {
        building.construction = null;
      } else {
        building.construction ??= { workDoneSeconds: 0, workRequiredSeconds: showcaseWorkRequiredSeconds, builderWorkerIds: [...crew] };
        building.construction.workDoneSeconds = showcaseWorkRequiredSeconds * shareDone;
      }
    }
  }
}

/** A builder standing at work on the site (the presentation decides where around it). */
function addBuilder(state: GameState, site: Building): Worker {
  const home = Object.values(state.buildings).find((building) => building.housing !== null) ?? site;
  const worker: Worker = {
    id: `worker-${state.nextEntityNumber++}`,
    homeId: home.id,
    workplaceId: site.id,
    islandId: site.islandId,
    activity: { kind: 'atWork', shiftSecondsRemaining: 60 },
    position: site.tile,
    previousPosition: site.tile,
  };
  state.workers[worker.id] = worker;
  return worker;
}
