// What a train will load at the next station it calls at, worked out by
// running the simulation's own cargo rules (unloadCargoAt, loadCargoAt) on a
// trial copy of the railway. The live world is never touched. This answers
// "what will this train take on next, and for where" with the rules
// themselves, not a re-telling of them.
//
// The trial copy shares everything with the live state except the railways
// and the statistics (the only things the cargo rules change), and is kept
// for as long as the live state, so the travel searches it needs are made
// once and reused, like the game's own.

import type { GameData, ResourceKind } from '../../../game-data';
import type { GameState, Railway, RailwayStationId, Train } from '../../../simulation';
import { cartViewOf, loadCargoAt, stationsAhead, unloadCargoAt } from '../../state/simulationQueries';

export interface PlannedLoad {
  readonly resource: ResourceKind;
  readonly amount: number;
  readonly destinationStationId: RailwayStationId;
}

export interface NextCall {
  readonly stationId: RailwayStationId;
  /** True if the train is standing there now (it has unloaded already). */
  readonly isStandingThere: boolean;
  readonly loads: readonly PlannedLoad[];
}

/** Amounts smaller than this are rounding left-overs, not goods. */
const negligibleAmount = 1e-6;

const trialStates = new WeakMap<GameState, GameState>();

/**
 * The station the train calls at next (the one it stands at, or the first
 * ahead) and what it will load there, as if it arrived now; null if it calls
 * at no station. Assumes the station it calls at after that come in the same
 * order as from where it is now.
 */
export function nextCallOf(state: GameState, data: GameData, railway: Railway, train: Train): NextCall | null {
  const stationIdsAhead = [...new Set(stationsAhead(railway, train.id, data.railway).map((call) => call.stationId))];
  const isStandingThere = train.activity.kind === 'atStation';
  const stationId = train.activity.kind === 'atStation' ? train.activity.stationId : stationIdsAhead[0];
  if (stationId === undefined) {
    return null;
  }
  const trial = trialStateFor(state);
  const trialRailway = trial.railways[railway.islandId];
  const trialTrain = trialRailway?.trains[train.id];
  const trialStation = trialRailway?.stations[stationId];
  if (trialRailway === undefined || trialTrain === undefined || trialStation === undefined) {
    return null;
  }
  if (!isStandingThere) {
    unloadCargoAt(trial, data, trialRailway, trialTrain, trialStation);
  }
  const aboardBefore = trialTrain.cargo.map((load) => ({ ...load }));
  const onwardIds = stationIdsAhead.filter((id) => id !== stationId);
  loadCargoAt(trial, data, cartViewOf(trial, data), trialTrain, trialStation, onwardIds);
  return { stationId, isStandingThere, loads: newlyLoaded(aboardBefore, trialTrain) };
}

function newlyLoaded(aboardBefore: readonly PlannedLoad[], train: Train): PlannedLoad[] {
  return train.cargo
    .map((load) => {
      const earlier = aboardBefore.find((other) => other.resource === load.resource && other.destinationStationId === load.destinationStationId);
      return { resource: load.resource, destinationStationId: load.destinationStationId, amount: load.amount - (earlier?.amount ?? 0) };
    })
    .filter((load) => load.amount > negligibleAmount);
}

/** The trial copy of the live state, brought into step with it: fresh railways and statistics to change freely. */
function trialStateFor(state: GameState): GameState {
  const trial = trialStates.get(state) ?? { ...state, railways: {}, statistics: structuredClone(state.statistics) };
  trialStates.set(state, trial);
  const trialRailways = trial.railways;
  for (const islandId of Object.keys(trialRailways)) {
    delete trialRailways[islandId];
  }
  Object.assign(trialRailways, structuredClone(state.railways));
  Object.assign(trial.statistics, structuredClone(state.statistics));
  return trial;
}
