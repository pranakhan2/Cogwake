// One row per train for the logistics tab: its wagons, where it is, what it
// is doing and why it is held, what is aboard and for where, its
// passengers, and what it will pick up at its next call.

import type { GameData } from '../../../game-data';
import { loopTrainCapacity, type GameState, type LoopTrain, type LoopTrainHoldReason } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import { islandNameOf, shortId } from '../../state/stateAccess';
import { stationLabel, trainLabel, trainsOf } from '../../state/transportAccess';
import { nextCallOf } from './plannedLoading';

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

const holdExplanations: Record<LoopTrainHoldReason, string> = {
  trainAhead: 'keeping its distance from the train ahead',
  waitingForJunction: 'waiting its turn at a junction',
};

export function trainRows(state: GameState, data: GameData, islandFilter: string): TrainRow[] {
  return trainsOf(state)
    .filter(({ railway }) => islandFilter === 'all' || railway.islandId === islandFilter)
    .map(({ railway, train }) => {
      const nextCall = nextCallOf(railway, train);
      const passengers = train.passengers.reduce((total, group) => total + group.count, 0);
      return {
        trainId: train.id,
        train: trainLabel(train.id),
        island: islandNameOf(state, railway.islandId),
        wagons: wagonsText(train, data),
        position: positionText(train),
        state: stateText(train),
        cargo: loadsText(train.goods.map((load) => ({ resource: load.resource, amount: load.amount, destinationStationId: load.toStationId }))),
        passengers: passengers === 0 ? '—' : `${passengers}: ${train.passengers.flatMap((group) => group.workerIds).map(shortId).join(' ')}`,
        nextLoad: nextCall === null ? 'no call planned' : `${nextCall.isStandingThere ? 'here at' : 'at'} ${stationLabel(nextCall.stationId)}: ${loadsText(nextCall.loads, 'nothing')}`,
      };
    });
}

/** "2 goodsWagon, 1 passengerCarriage; 12/20 units aboard". */
function wagonsText(train: LoopTrain, data: GameData): string {
  const counts = new Map<string, number>();
  train.wagons.forEach((wagon) => counts.set(wagon, (counts.get(wagon) ?? 0) + 1));
  const wagons = [...counts].map(([wagon, count]) => `${count} ${wagon}`).join(', ') || 'locomotive only';
  const aboard = train.goods.reduce((total, load) => total + load.amount, 0);
  return `${wagons}; ${formatAmount(aboard)}/${loopTrainCapacity(train, data.railway).goodsUnits} units aboard`;
}

function positionText(train: LoopTrain): string {
  const front = train.trail.tiles[0];
  return front === undefined ? 'not yet on the track' : `heading into (${front.column}, ${front.row})`;
}

function stateText(train: LoopTrain): string {
  const activity = train.activity;
  if (activity.kind === 'atStation') {
    return `at ${stationLabel(activity.stationId)}, ${activity.secondsLeft.toFixed(1)}s left`;
  }
  if (activity.kind === 'resting') {
    return `resting at ${stationLabel(activity.stationId)}: nothing to do`;
  }
  return train.holdReason === null ? 'running' : `held: ${holdExplanations[train.holdReason]}`;
}

function loadsText(loads: readonly { readonly resource: string; readonly amount: number; readonly destinationStationId: string | null }[], emptyText = 'empty'): string {
  const destination = (id: string | null) => (id === null ? 'next call' : shortId(id));
  return loads.length === 0 ? emptyText : loads.map((load) => `${formatAmount(load.amount)} ${load.resource} → ${destination(load.destinationStationId)}`).join(', ');
}
