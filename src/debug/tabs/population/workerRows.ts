// One row per worker for the population tab: where they live and work, what
// they are doing, the journey leg under way, the time left on their shift or
// rest, and whether their cottage is fed. Pure: reads the state, builds text.

import type { GameData } from '../../../game-data';
import type { GameState, JourneyLeg, Worker } from '../../../simulation';
import { isBuilder as isBuildingSomething, totalSeconds, whyWorkerHasNoJob } from '../../state/simulationQueries';
import { buildingLabelById, buildingWithId, isSettlingIn, islandNameOf, workersOf } from '../../state/stateAccess';
import { stationLabel, workplaceLabel } from '../../state/transportAccess';

export type WorkerStateFilter = 'all' | 'jobless' | 'hungry' | 'builders' | 'atHome' | 'atWork' | 'travelling' | 'waitingForTrain' | 'idle';

export const workerStateFilters: readonly WorkerStateFilter[] = ['all', 'jobless', 'hungry', 'builders', 'atHome', 'atWork', 'travelling', 'waitingForTrain', 'idle'];

export interface WorkerRow {
  readonly workerId: string;
  readonly islandId: string;
  readonly island: string;
  readonly home: string;
  readonly workplace: string;
  readonly activity: string;
  readonly journeyLeg: string;
  readonly timeLeft: string;
  readonly food: string;
  readonly isHungry: boolean;
  readonly isJobless: boolean;
  readonly isBuilder: boolean;
}

export function workerRows(state: GameState, data: GameData, islandFilter: string, stateFilter: WorkerStateFilter): WorkerRow[] {
  return workersOf(state)
    .filter((worker) => islandFilter === 'all' || worker.islandId === islandFilter)
    .map((worker) => workerRow(state, data, worker))
    .filter((row) => matchesStateFilter(state, row, stateFilter));
}

function workerRow(state: GameState, data: GameData, worker: Worker): WorkerRow {
  const home = buildingWithId(state, worker.homeId);
  const isBuilder = isBuildingSomething(state, worker);
  const isFed = home?.housing?.residentsAreFed ?? false;
  const joblessReason = whyWorkerHasNoJob(state, data, worker);
  return {
    workerId: worker.id,
    islandId: worker.islandId,
    island: islandNameOf(state, worker.islandId),
    home: buildingLabelById(state, worker.homeId),
    workplace:
      worker.workplaceId === null
        ? `none (${joblessReason === 'noneWithinReach' ? 'free posts out of reach' : 'no free posts on island'})`
        : `${workplaceLabel(state, worker.workplaceId)}${isBuilder ? ' [building it]' : ''}`,
    activity: activityText(worker, isBuilder),
    journeyLeg: journeyLegText(state, worker),
    timeLeft: timeLeftText(worker),
    food: isFed ? `fed ${Math.ceil(home?.housing?.fedSecondsRemaining ?? 0)}s` : 'HUNGRY',
    isHungry: !isFed,
    isJobless: worker.workplaceId === null,
    isBuilder,
  };
}

function matchesStateFilter(state: GameState, row: WorkerRow, filter: WorkerStateFilter): boolean {
  const activityKind = state.workers[row.workerId]?.activity.kind;
  switch (filter) {
    case 'all':
      return true;
    case 'jobless':
      return row.isJobless;
    case 'hungry':
      return row.isHungry;
    case 'builders':
      return row.isBuilder;
    case 'travelling':
      return activityKind === 'walking' || activityKind === 'ridingTrain';
    default:
      return activityKind === filter;
  }
}

function activityText(worker: Worker, isBuilder: boolean): string {
  const activity = worker.activity;
  switch (activity.kind) {
    case 'atHome':
      return worker.workplaceId === null ? 'at home, jobless' : 'at home, resting';
    case 'atWork':
      return isBuilder ? 'building on site' : 'at work';
    case 'walking':
      return isSettlingIn(worker) ? 'settler walking to new home' : `walking ${activity.journey.purpose === 'toWork' ? 'to work' : 'home'}`;
    case 'waitingForTrain':
      return `waiting for train ${activity.journey.purpose === 'toWork' ? 'to work' : 'home'}`;
    case 'ridingTrain':
      return `riding train ${activity.journey.purpose === 'toWork' ? 'to work' : 'home'}`;
    case 'idle':
      return 'idle (nothing planned)';
    default:
      return String((activity as { kind?: unknown }).kind ?? 'unknown');
  }
}

function journeyLegText(state: GameState, worker: Worker): string {
  const activity = worker.activity;
  if (activity.kind !== 'walking' && activity.kind !== 'waitingForTrain' && activity.kind !== 'ridingTrain') {
    return '—';
  }
  const journey = activity.journey;
  const leg = journey.legs[journey.currentLegIndex];
  const prefix = `leg ${journey.currentLegIndex + 1}/${journey.legs.length} to ${workplaceLabel(state, journey.destinationId)}: `;
  if (leg === undefined) {
    return `${prefix}none`;
  }
  const along = activity.kind === 'walking' ? activity.secondsAlongLeg : null;
  return prefix + legText(leg, along);
}

/** Walking legs are timed, not measured: "walk 4.0/12.5 s over 9 tiles". */
function legText(leg: JourneyLeg, secondsAlong: number | null): string {
  if (leg.kind === 'walk') {
    const length = `${totalSeconds(leg.path).toFixed(1)} s over ${leg.path.tiles.length} tiles`;
    return secondsAlong === null ? `walk ${length}` : `walk ${secondsAlong.toFixed(1)}/${length}`;
  }
  return `ride ${stationLabel(leg.boardingStationId)} → ${stationLabel(leg.alightingStationId)}`;
}

function timeLeftText(worker: Worker): string {
  const activity = worker.activity;
  if (activity.kind === 'atWork') {
    return `shift ${Math.ceil(activity.shiftSecondsRemaining)}s`;
  }
  if (activity.kind === 'atHome') {
    return activity.restSecondsRemaining > 0 ? `rest ${Math.ceil(activity.restSecondsRemaining)}s` : 'rested';
  }
  return '—';
}
