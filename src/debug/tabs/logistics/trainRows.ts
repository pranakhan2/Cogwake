// One row per train for the logistics tab: its wagons, where it is (main
// line or branch trip), what it is doing and why it is held, what is aboard
// and for where, its passengers, and what it will load at its next call.

import type { GameData } from '../../../game-data';
import type { GameState, RailwayCargoLoad, Train, TrainHoldReason } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import { cargoAboardUnits, cargoCapacityOf } from '../../state/simulationQueries';
import { islandNameOf, shortId } from '../../state/stateAccess';
import { stationLabel, trainLabel, trainsOf } from '../../state/transportAccess';
import { nextCallOf, type PlannedLoad } from './plannedLoading';

export interface TrainRow {
  readonly trainId: string;
  readonly train: string;
  readonly island: string;
  readonly wagons: string;
  readonly position: string;
  readonly state: string;
  readonly cargo: string;
  readonly passengers: string;
  readonly nextLoad: string;
}

const holdExplanations: Record<TrainHoldReason, string> = {
  trainAhead: 'keeping its distance from the train ahead',
  joiningMainLine: 'back from a branch, waiting to rejoin the main line',
  givingWayAtJunction: 'giving way to a train leaving a branch',
  endOfLine: 'at the end of the line, waiting for the convoy to turn round',
};

export function trainRows(state: GameState, data: GameData, islandFilter: string): TrainRow[] {
  return trainsOf(state)
    .filter(({ railway }) => islandFilter === 'all' || railway.islandId === islandFilter)
    .map(({ railway, train }) => {
      const nextCall = nextCallOf(state, data, railway, train);
      return {
        trainId: train.id,
        train: trainLabel(train.id),
        island: islandNameOf(state, railway.islandId),
        wagons: wagonsText(train, data),
        position: positionText(train),
        state: stateText(train),
        cargo: cargoText(train.cargo),
        passengers: train.passengerWorkerIds.length === 0 ? '—' : `${train.passengerWorkerIds.length}: ${train.passengerWorkerIds.map(shortId).join(' ')}`,
        nextLoad: nextCall === null ? 'calls at no station' : `${nextCall.isStandingThere ? 'here at' : 'at'} ${stationLabel(nextCall.stationId)}: ${cargoText(nextCall.loads, 'nothing')}`,
      };
    });
}

/** "2 goodsWagon, 1 passengerCarriage; 12/20 units aboard". */
function wagonsText(train: Train, data: GameData): string {
  const counts = new Map<string, number>();
  train.wagons.forEach((wagon) => counts.set(wagon, (counts.get(wagon) ?? 0) + 1));
  const wagons = [...counts].map(([wagon, count]) => `${count} ${wagon}`).join(', ') || 'locomotive only';
  return `${wagons}; ${formatAmount(cargoAboardUnits(train))}/${cargoCapacityOf(train, data.railway)} units aboard`;
}

function positionText(train: Train): string {
  const front = train.trail.tiles[0];
  const where = front === undefined ? 'nowhere' : `heading into (${front.column}, ${front.row})`;
  const trip = train.branchTrip === null ? 'main line' : `branch ${shortId(train.branchTrip.branchId)} ${train.branchTrip.phase}`;
  return `${where}, ${trip}${train.locomotiveAtFront ? '' : ', pushed'}`;
}

function stateText(train: Train): string {
  const activity = train.activity;
  if (activity.kind === 'atStation') {
    return `at ${stationLabel(activity.stationId)}, leaves in ${activity.secondsUntilDeparture.toFixed(1)}s`;
  }
  return train.holdReason === null ? 'running' : `held: ${holdExplanations[train.holdReason]}`;
}

function cargoText(loads: readonly (RailwayCargoLoad | PlannedLoad)[], emptyText = 'empty'): string {
  return loads.length === 0 ? emptyText : loads.map((load) => `${formatAmount(load.amount)} ${load.resource} → ${shortId(load.destinationStationId)}`).join(', ');
}
