// What a loop-railway train is up to, in a few plain words for the railway
// panel and the train inspector: its errand ("Fetching 8 wood from Mill Halt
// for Quarry Halt", "Nothing to do just now: running gently round"), or why
// it is held up, or that it is still on its way to the track.

import type { GameData } from '../../game-data';
import { trainActivityOf, type GameState, type LoopTrain, type LoopTrainErrand } from '../../simulation';
import { trainText } from '../text';
import { amountsAsList, describeAmounts } from './affordability';
import { stationName } from './names';

export function trainActivityWords(state: GameState, data: GameData, train: LoopTrain, isOnTheWay = false): string {
  if (isOnTheWay) {
    return trainText.onTheWay;
  }
  if (train.activity.kind === 'atStation') {
    return trainText.atStation(stationName(state, train.activity.stationId));
  }
  if (train.holdReason !== null) {
    return trainText.heldBecause[train.holdReason];
  }
  return errandWords(state, data, trainActivityOf(train).errand);
}

function errandWords(state: GameState, data: GameData, errand: LoopTrainErrand): string {
  const goods = (resource: keyof GameData['resources'], amount: number) => describeAmounts(amountsAsList({ [resource]: Math.round(amount) }, data), data);
  switch (errand.kind) {
    case 'deliveringGoods':
      return trainText.errand.deliveringGoods(goods(errand.resource, errand.amount), stationName(state, errand.toStationId));
    case 'takingPassengers':
      return trainText.errand.takingPassengers(trainText.passengersWord(errand.count), stationName(state, errand.toStationId));
    case 'fetchingGoods':
      return trainText.errand.fetchingGoods(goods(errand.resource, errand.amount), stationName(state, errand.fromStationId), stationName(state, errand.toStationId));
    case 'fetchingPassengers':
      return trainText.errand.fetchingPassengers(trainText.passengersWord(errand.count), stationName(state, errand.fromStationId), stationName(state, errand.toStationId));
    case 'circulating':
      return trainText.errand.circulating;
    case 'resting':
      return trainText.errand.resting(stationName(state, errand.stationId));
  }
}
