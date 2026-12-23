// What the build dock shows for each item on the island in view: whether a
// goal still locks it, whether it cannot be used here yet (no track to put
// a station on, no harbour to sail from), what the stores lack to pay for
// it, and whether it is the goal card's next step. A pure function of the
// game state, so the grouping and its marks can be tested without a page.

import type { BuildingKind, GameData, ResourceAmounts, VesselKind } from '../../game-data';
import { berthOf, canEverBeUnlocked, dockKindFor, hasItsLandmark, isUnderConstruction, islandStorageTotals, loopTrainCost, unlockedBuildingKinds, type Building, type GameState, type IslandId } from '../../simulation';
import type { GuidanceAction } from '../guidance/adviceTypes';
import { amountsAsList, missingForConstruction, type MissingResource } from '../queries/affordability';
import { hasTrack, railwayOf } from '../queries/railwayFigures';
import { lockedNoteFor } from '../queries/unlocks';
import { buildDockText, toolCardText, vesselWords, type OfferedTransportTool } from '../text';
import { buildCategories, buildItemKey, itemKeySuggestedBy, type BuildCategoryId, type BuildItem } from './buildCatalogue';

export interface BuildItemState {
  readonly item: BuildItem;
  readonly key: string;
  /** Which goal opens it, in the player's words; null once it is open. */
  readonly lockedNote: string | null;
  /** Why it cannot be used on this island yet; null when it can. */
  readonly unavailableNote: string | null;
  /** What the island's stores lack to pay for it (track and roads: one tile's worth). */
  readonly missing: readonly MissingResource[];
  readonly isNextStep: boolean;
}

export interface BuildCategoryState {
  readonly id: BuildCategoryId;
  readonly items: readonly BuildItemState[];
  /** One of its items is the goal card's next step: the dock makes its button glint. */
  readonly holdsNextStep: boolean;
}

/** Everything the dock needs to know about the moment. */
export interface BuildSituation {
  readonly state: GameState;
  readonly data: GameData;
  /** The island the camera is over: it pays, and it is where things go. */
  readonly islandId: IslandId;
  /** The goal card's suggested action, if it has one. */
  readonly suggestion: GuidanceAction | null;
  /** False in the stand-in world without WebGL, where nothing can be drawn on the map. */
  readonly canDrawOnMap: boolean;
}

export function describeBuildCategories(situation: BuildSituation): BuildCategoryState[] {
  const suggestedKey = suggestedKeyFor(situation);
  return buildCategories(situation.data).map((category) => {
    const items = category.items.filter((item) => belongsToThisWorld(situation, item)).map((item) => describeItem(situation, item, suggestedKey));
    return { id: category.id, items, holdsNextStep: items.some((item) => item.isNextStep) };
  });
}

/** An older save's world without the coal island or the clay shoals has no use for a coal mine or a clay pit, and no goal to open one. */
function belongsToThisWorld({ state, data }: BuildSituation, item: BuildItem): boolean {
  const unlockedAs = buildingThatUnlocks(data, item);
  return unlockedAs === null || canEverBeUnlocked(state, data, unlockedAs);
}

/** A building opens with itself, a route with the dock its vessel calls at; the tools are never locked. */
function buildingThatUnlocks(data: GameData, item: BuildItem): BuildingKind | null {
  switch (item.kind) {
    case 'building':
      return item.buildingKind;
    case 'seaRoute':
      return dockKindFor(data, item.vessel);
    case 'transportTool':
      return null;
  }
}

/** The first finished dock for the vessel on the island, where a route charted from the build dock sets out. */
export function finishedDockOn(state: GameState, data: GameData, islandId: IslandId, vessel: VesselKind): Building | null {
  return finishedDocks(state, data, vessel).find((dock) => dock.islandId === islandId) ?? null;
}

function describeItem(situation: BuildSituation, item: BuildItem, suggestedKey: string | null): BuildItemState {
  const key = buildItemKey(item);
  const lockedNote = lockedNoteOf(situation, item);
  const unavailableNote = lockedNote === null ? unavailableNoteOf(situation, item) : null;
  const missing = lockedNote === null && unavailableNote === null ? missingFor(situation, item) : [];
  return { item, key, lockedNote, unavailableNote, missing, isNextStep: key === suggestedKey && lockedNote === null };
}

/** The suggestion's item, unless it is a building meant for another island than the one in view. */
function suggestedKeyFor({ suggestion, islandId }: BuildSituation): string | null {
  if (suggestion?.kind === 'build' && suggestion.islandId !== islandId) {
    return null;
  }
  return itemKeySuggestedBy(suggestion);
}

function lockedNoteOf({ state, data }: BuildSituation, item: BuildItem): string | null {
  const lockingBuilding = buildingThatUnlocks(data, item);
  if (lockingBuilding === null || unlockedBuildingKinds(state, data).includes(lockingBuilding)) {
    return null;
  }
  return lockedNoteFor(state, data, lockingBuilding);
}

function unavailableNoteOf({ state, data, islandId, canDrawOnMap }: BuildSituation, item: BuildItem): string | null {
  if (item.kind === 'seaRoute') {
    if (finishedDockOn(state, data, islandId, item.vessel) === null) {
      return vesselWords[item.vessel].card.needsDockHere;
    }
    const dockElsewhere = finishedDocks(state, data, item.vessel).some((dock) => dock.islandId !== islandId);
    return dockElsewhere ? null : vesselWords[item.vessel].card.needsDockElsewhere;
  }
  if (item.kind === 'building') {
    return hasItsLandmark(state, data, item.buildingKind, islandId) ? buildDockText.oneIsEnough : null;
  }
  if (!canDrawOnMap) {
    return toolCardText.needsWorldView;
  }
  return toolNeedsTrack(item.tool) && !hasTrack(railwayOf(state, islandId)) ? toolCardText.needsTrack : null;
}

function toolNeedsTrack(tool: OfferedTransportTool): boolean {
  return tool === 'placeStation' || tool === 'buyTrain';
}

function missingFor({ state, data, islandId }: BuildSituation, item: BuildItem): readonly MissingResource[] {
  if (item.kind === 'building') {
    return missingForConstruction(state, data, item.buildingKind, islandId);
  }
  const cost = item.kind === 'transportTool' ? toolCost(item.tool, data) : data.vehicles[item.vessel].cost;
  const stored = islandStorageTotals(state, data, islandId);
  const shortfall = Object.fromEntries(
    data.resourceKinds.map((resource) => [resource, Math.max(0, (cost[resource] ?? 0) - (stored[resource] ?? 0))]),
  );
  return amountsAsList(shortfall, data);
}

/** What a tool costs to use once: one tile of track or road, a station, the cheapest train; taking up and removing are free. */
export function toolCost(tool: OfferedTransportTool, data: GameData): ResourceAmounts {
  switch (tool) {
    case 'drawTrack':
      return data.railway.track.trackCostPerTile;
    case 'placeStation':
      return data.railway.track.stationCost;
    case 'buyTrain':
      return loopTrainCost(['goodsWagon'], data.railway);
    case 'drawRoad':
      return data.roads.roadCostPerTile;
    case 'removeRoad':
    case 'remove':
      return {};
  }
}

function finishedDocks(state: GameState, data: GameData, vessel: VesselKind): Building[] {
  return Object.values(state.buildings).filter((building) => berthOf(data, building) === vessel && !isUnderConstruction(building));
}
