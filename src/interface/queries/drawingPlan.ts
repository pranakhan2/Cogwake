// What the drawing bar says about the plan the world view is previewing:
// length, cost or refund, bridges and climbs, lap time, how long the
// builders would take, and the first reason it cannot be done, all read
// from the rules' own plan. Build time counts the company crew alone, so
// it is the longest it should take: jobless builders make it quicker.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { TransportPreview } from '../../presentation';
import {
  companyCrewWorkPerSecond,
  previewStation,
  roadBuildSteps,
  roadRemovalRefund,
  trackBuildSteps,
  type GameState,
  type IslandId,
} from '../../simulation';
import { refusalWords, roadRefusalWords, trackRefusalWords } from '../feedback/refusalWords';
import { stationRefusalText, trackRemovalRefusalText } from '../text';

export interface PlanFigures {
  readonly lengthTiles: number | null;
  /** What it costs to build; empty for removals. */
  readonly cost: ResourceAmounts;
  /** What comes back for a removal; empty when building. */
  readonly refund: ResourceAmounts;
  readonly bridgeCount: number;
  readonly steepestClimbLevels: number | null;
  readonly levelCrossingCount: number;
  readonly lapSecondsBefore: number | null;
  readonly lapSecondsAfter: number | null;
  readonly buildSeconds: number | null;
  readonly closesLoop: boolean;
  readonly startsBranch: boolean;
  /** Why it cannot be done, in the foreman's words; null when it can. */
  readonly refusal: string | null;
  /** True once the finger has lifted and the plan waits for confirm or cancel. */
  readonly isPending: boolean;
}

const nothing: ResourceAmounts = {};

export function planFiguresOf(state: GameState, data: GameData, preview: TransportPreview): PlanFigures {
  const blank = {
    lengthTiles: null,
    cost: nothing,
    refund: nothing,
    bridgeCount: 0,
    steepestClimbLevels: null,
    levelCrossingCount: 0,
    lapSecondsBefore: null,
    lapSecondsAfter: null,
    buildSeconds: null,
    closesLoop: false,
    startsBranch: false,
  };
  switch (preview.tool) {
    case 'drawTrack': {
      const plan = preview.plan;
      const steps = plan.isBuildable ? trackBuildSteps(plan, data.railway) : [];
      return {
        ...blank,
        lengthTiles: plan.lengthTiles,
        cost: plan.cost,
        bridgeCount: plan.bridges.length,
        steepestClimbLevels: plan.steepestClimbLevels,
        lapSecondsBefore: plan.lapSecondsBefore,
        lapSecondsAfter: plan.lapSecondsAfter,
        buildSeconds: buildSecondsOf(state, data, plan.islandId, steps.map((step) => step.buildSeconds)),
        closesLoop: plan.kind === 'closeLoop' || plan.kind === 'firstLoop',
        startsBranch: plan.kind === 'newBranch',
        refusal: preview.firstRefusal === null ? null : trackRefusalWords(preview.firstRefusal, data),
        isPending: preview.isPending,
      };
    }
    case 'drawRoad': {
      const plan = preview.plan;
      const steps = plan.isBuildable ? roadBuildSteps(plan, state.roads, data.roads) : [];
      return {
        ...blank,
        lengthTiles: plan.newTiles.length,
        cost: plan.cost,
        bridgeCount: plan.bridges.length,
        steepestClimbLevels: plan.steepestClimbLevels,
        levelCrossingCount: plan.levelCrossings.length,
        buildSeconds: buildSecondsOf(state, data, plan.islandId, steps.map((step) => step.buildSeconds)),
        refusal: preview.firstRefusal === null ? null : roadRefusalWords(preview.firstRefusal, data),
        isPending: preview.isPending,
      };
    }
    case 'removeTrack':
      return {
        ...blank,
        lengthTiles: preview.plan.tilesToRemove.length,
        refund: preview.plan.refund,
        refusal: preview.plan.refusal === null ? null : trackRemovalRefusalText[preview.plan.refusal.reason],
        isPending: preview.isPending,
      };
    case 'removeRoad':
      return { ...blank, lengthTiles: preview.tiles.length, refund: roadRemovalRefund(preview.tiles, data.roads), refusal: null, isPending: preview.isPending };
    case 'placeStation': {
      const stationPreview = previewStation(state, data, preview.tile);
      const shortfall = Object.keys(stationPreview.missingResources).length > 0 ? refusalWords({ reason: 'cannotAfford', missingResources: stationPreview.missingResources }, data) : null;
      return {
        ...blank,
        cost: stationPreview.cost,
        buildSeconds: buildSecondsOf(state, data, stationPreview.islandId, [stationPreview.step.workRequiredSeconds]),
        refusal: preview.refusal === null ? shortfall : stationRefusalText[preview.refusal],
        isPending: false,
      };
    }
  }
}

function buildSecondsOf(state: GameState, data: GameData, islandId: IslandId | null, stepSeconds: readonly number[]): number | null {
  if (islandId === null || stepSeconds.length === 0) {
    return null;
  }
  const work = stepSeconds.reduce((total, seconds) => total + seconds, 0);
  return Math.ceil(work / companyCrewWorkPerSecond(state, data, islandId));
}
