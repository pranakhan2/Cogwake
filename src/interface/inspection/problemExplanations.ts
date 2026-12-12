// Why a producer is stuck, in the words that point at the fix. A full store:
// its goods go only by slow long haul, no storehouse has room for them, the storehouses that collect are themselves full
// of that good, or the goods are waiting for a train. Empty posts: nobody
// lives on the island, everyone already has a job, or nobody can reach it.

import type { GameData, ResourceKind } from '../../game-data';
import { storehousesOnIsland, type Building, type GameState } from '../../simulation';
import { collectingHubs, longHaulerOf } from '../queries/cartService';
import { islandName } from '../queries/islandOverview';
import { listOfBuildingNames, placeName } from '../queries/names';
import { whyPostsAreEmpty, type EmptyPostsReason } from '../queries/staffing';
import { collectionText, staffingText, stallExplanations } from '../text';

export interface Explanation {
  readonly text: string;
  /** A warning needs the player to act; a normal note only explains. */
  readonly tone: 'normal' | 'warning';
}

/** Null when every post is filled. */
export function explainEmptyPosts(state: GameState, data: GameData, workplace: Building): Explanation | null {
  const reason = whyPostsAreEmpty(state, data, workplace);
  if (reason === null) {
    return null;
  }
  const name = islandName(state, workplace.islandId);
  const explanations: Readonly<Record<EmptyPostsReason, () => string>> = {
    nobodyLivesOnIsland: () => staffingText.nobodyLivesHere(name),
    everyoneEmployed: () => staffingText.everyoneEmployed(name),
    nobodyCanReach: () => staffingText.nobodyCanReach(data.roads.walkingRangeSeconds),
  };
  return { text: explanations[reason](), tone: reason === 'everyoneEmployed' ? 'normal' : 'warning' };
}

export function explainFullStore(state: GameState, data: GameData, producer: Building): string {
  const hubs = collectingHubs(state, data, producer);
  if (hubs.length === 0) {
    const hauler = longHaulerOf(state, data, producer);
    return hauler === null ? collectionText.storeFullNothingCollects : collectionText.storeFullLongHaul(placeName(state, data, hauler.hub.id));
  }
  const storehouses = hubs
    .map((entry) => state.buildings[entry.hub.id])
    .filter((building): building is Building => building !== undefined && data.buildings[building.kind].isStorehouse);
  const hasTrainCollection = hubs.length > storehouses.length;
  // A train can carry goods on to other storehouses, so with one calling only a full island stops work.
  const blockingStorehouses = hasTrainCollection ? storehousesOnIsland(state, data, producer.islandId) : storehouses;
  const fullResource = outputsOf(data, producer).find(
    (resource) =>
      blockingStorehouses.length > 0 && blockingStorehouses.every((storehouse) => isFullOf(data, storehouse, resource)),
  );
  if (fullResource !== undefined && storehouses.length > 0) {
    return collectionText.storehouseFull(
      data.resources[fullResource].displayName.toLowerCase(),
      listOfBuildingNames(state, data, storehouses),
    );
  }
  return hasTrainCollection ? collectionText.waitingForTrain : stallExplanations.outputStorageFull;
}

function outputsOf(data: GameData, producer: Building): ResourceKind[] {
  const outputs = data.buildings[producer.kind].production?.outputs ?? {};
  return data.resourceKinds.filter((resource) => (outputs[resource] ?? 0) > 0);
}

function isFullOf(data: GameData, storehouse: Building, resource: ResourceKind): boolean {
  return (storehouse.storage[resource] ?? 0) >= data.buildings[storehouse.kind].storageCapacityPerResource;
}
