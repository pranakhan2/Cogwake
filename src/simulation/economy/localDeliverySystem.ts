// Local delivery system: moves goods between buildings and the stations,
// depots and harbours whose catchment radius they lie in. Producer output is
// collected into a serving storehouse or station (a storehouse receiving it
// adds to statistics.resourcesDeliveredToStorehouses); consumer inputs (such
// as the smelter's ore and wood) are supplied from them. This is how the first
// wood reaches the home depot before there is any railway.
//
// Output goes to a serving storehouse when there is one with room, because
// there it can be spent at once; otherwise it waits on the platform of a
// serving station that a train calls at. A station no line stops at collects
// nothing, so goods never pile up where no train will fetch them. Inputs are
// drawn from serving storehouses first, then from station platforms, where
// trains leave supplies for the consumer; consumers are kept topped up to
// their storage capacity. Moving goods on from a platform into a storehouse
// or onto a train is the train system's work.

import type { GameData, ProductionRecipe, ResourceKind } from '../../game-data';
import type { GameState } from '../GameState';
import type { Building } from './buildingState';
import { freeSpaceFor, storeInBuilding, takeFromBuilding } from './buildingStorage';
import { buildingsServing, isStationWithTrainService, isStorehouse } from './catchment';
import { isUnderConstruction } from './constructionSites';
import { recordDeliveryToStorehouse } from './deliveryStatistics';
import { amountOf, positiveEntriesOf } from './resourceAmounts';

export function deliverWithinCatchments(state: GameState, data: GameData): void {
  for (const building of Object.values(state.buildings)) {
    const recipe = data.buildings[building.kind].production;
    if (recipe === null || isUnderConstruction(building)) {
      continue;
    }
    const servers = buildingsServing(state, data, building);
    if (servers.length > 0) {
      collectOutputs(state, data, building, recipe, servers);
      supplyInputs(data, building, recipe, servers);
    }
  }
}

function collectOutputs(
  state: GameState,
  data: GameData,
  producer: Building,
  recipe: ProductionRecipe,
  servers: readonly Building[],
): void {
  const receivers = [
    ...servers.filter((server) => isStorehouse(data, server)),
    ...servers.filter((server) => isStationWithTrainService(state, server)),
  ];
  for (const [resource] of positiveEntriesOf(recipe.outputs)) {
    for (const receiver of receivers) {
      const moved = moveGoods(data, producer, receiver, resource, amountOf(producer.storage, resource));
      if (isStorehouse(data, receiver)) {
        recordDeliveryToStorehouse(state, resource, moved);
      }
    }
  }
}

function supplyInputs(
  data: GameData,
  consumer: Building,
  recipe: ProductionRecipe,
  servers: readonly Building[],
): void {
  const suppliers = [
    ...servers.filter((server) => isStorehouse(data, server)),
    ...servers.filter((server) => server.kind === 'station'),
  ];
  for (const [resource] of positiveEntriesOf(recipe.inputs)) {
    for (const supplier of suppliers) {
      moveGoods(data, supplier, consumer, resource, freeSpaceFor(consumer, resource, data));
    }
  }
}

/** Moves up to `wantedQuantity` of one resource, as much as the source has and the target can hold. */
function moveGoods(
  data: GameData,
  source: Building,
  target: Building,
  resource: ResourceKind,
  wantedQuantity: number,
): number {
  const quantity = Math.min(wantedQuantity, amountOf(source.storage, resource), freeSpaceFor(target, resource, data));
  if (quantity <= 0) {
    return 0;
  }
  takeFromBuilding(source, resource, quantity);
  storeInBuilding(target, { [resource]: quantity }, data);
  return quantity;
}
