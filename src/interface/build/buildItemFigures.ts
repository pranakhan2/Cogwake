// The words and numbers on an item card that help a decision: its name, its
// one short line, its price (once, per tile, "from", free, or a refund) and,
// for a building, the one figure that matters most: what a batch makes, how
// many it houses, or how much it holds. Read from game data, never written
// out by hand, so the cards follow the balance.

import type { BuildingKind, GameData, ResourceAmounts } from '../../game-data';
import { amountsAsList } from '../queries/affordability';
import { buildCardLines, buildDockText, percentOf, transportToolWords, vesselWords } from '../text';
import type { BuildItem } from './buildCatalogue';
import { toolCost } from './buildItemStates';

/** How the price reads: paid once, per tile drawn, the cheapest of several, nothing to pay, or paid back (taking up). */
export type PriceUnit = 'once' | 'perTile' | 'from' | 'free' | 'refund';

export interface ItemPrice {
  readonly amounts: ResourceAmounts;
  readonly unit: PriceUnit;
}

export interface ItemWords {
  readonly name: string;
  readonly line: string;
}

export function wordsFor(item: BuildItem, data: GameData): ItemWords {
  switch (item.kind) {
    case 'building':
      return { name: data.buildings[item.buildingKind].displayName, line: buildCardLines[item.buildingKind] };
    case 'transportTool':
      return { name: transportToolWords[item.tool].name, line: transportToolWords[item.tool].purpose };
    case 'seaRoute':
      return { name: vesselWords[item.vessel].card.name, line: vesselWords[item.vessel].card.line };
  }
}

export function priceOf(item: BuildItem, data: GameData): ItemPrice {
  if (item.kind === 'building') {
    return { amounts: data.buildings[item.buildingKind].constructionCost, unit: 'once' };
  }
  if (item.kind === 'seaRoute') {
    const { cost } = data.vehicles[item.vessel];
    return { amounts: cost, unit: Object.keys(cost).length === 0 ? 'free' : 'once' };
  }
  const amounts = toolCost(item.tool, data);
  if (Object.keys(amounts).length === 0) {
    // Only taking up track or road costs nothing, and all of what was paid comes back.
    return { amounts, unit: 'refund' };
  }
  const isDrawn = item.tool === 'drawTrack' || item.tool === 'drawRoad';
  return { amounts, unit: isDrawn ? 'perTile' : item.tool === 'buyTrain' ? 'from' : 'once' };
}

/**
 * The building's key figures, most telling first: ["2 stone a batch", "2 workers"],
 * ["Houses 4 settlers"], ["Carries 24"]; none for tools. Kept apart so each wraps as a whole.
 */
export function keyFiguresOf(item: BuildItem, data: GameData): string[] {
  switch (item.kind) {
    case 'building':
      return buildingFigures(item.buildingKind, data);
    case 'seaRoute':
      return item.vessel === 'airship' ? [buildDockText.carries(data.vehicles.airship.cargoCapacityUnits)] : [];
    case 'transportTool':
      return [];
  }
}

function buildingFigures(kind: BuildingKind, data: GameData): string[] {
  const definition = data.buildings[kind];
  if (definition.production !== null) {
    const { inputs, outputs } = definition.production;
    const making = amountsAsList(inputs, data).length === 0
      ? buildDockText.perBatch(describeGoods(outputs, data))
      : buildDockText.turnsInto(describeGoods(inputs, data), describeGoods(outputs, data));
    return definition.workerPosts > 0 ? [making, buildDockText.workers(definition.workerPosts)] : [making];
  }
  if (definition.housing !== null) {
    return [buildDockText.houses(definition.housing.residentCount)];
  }
  if (definition.landmark !== undefined) {
    return [buildDockText.hurriesWork(percentOf(definition.landmark.workHurry), definition.landmark.hearingTiles)];
  }
  return definition.isStorehouse ? [buildDockText.holdsEach(definition.storageCapacityPerResource)] : [];
}

/** "1 wood + 2 iron ore", lower case, in the game data's resource order. */
function describeGoods(amounts: ResourceAmounts, data: GameData): string {
  return amountsAsList(amounts, data)
    .map(({ resource, amount }) => `${amount} ${data.resources[resource].displayName.toLowerCase()}`)
    .join(buildDockText.goodsJoiner);
}
