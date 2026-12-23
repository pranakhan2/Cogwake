// The part of a cottage's panel about rebuilding it as a townhouse, and of a
// clock tower's about fitting its aether lamp: what it costs and gives, and, once the work is under way, how long it has left.

import type { BuildingDefinition, GameData } from '../../game-data';
import { isBuildingUnlocked, rebuildCost, rebuildKindFor, rebuildProgress, type Building, type GameState } from '../../simulation';
import { element, setFraction, setTextIfChanged } from '../dom/elements';
import { amountsAsList, describeAmounts } from '../queries/affordability';
import { roundedUpToFiveSeconds, secondsToFinishRebuilding } from '../queries/construction';
import { rebuildText } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection } from './Inspector';

/** What the panel can say or offer about rebuilding; when it changes, the panel is laid out afresh. */
export type RebuildStage = 'none' | 'offered' | 'underWay';

export function rebuildStageOf(state: GameState, data: GameData, building: Building): RebuildStage {
  if (building.rebuild !== undefined) {
    return 'underWay';
  }
  const newKind = rebuildKindFor(data, building.kind);
  return newKind !== null && isBuildingUnlocked(state, data, newKind) ? 'offered' : 'none';
}

export class RebuildSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly words = element('p', 'inspector-text');
  private readonly progressBar = element('div', 'progress-bar', element('span', 'progress-bar__fill'));

  constructor(
    private readonly data: GameData,
    building: Building,
  ) {
    this.element = inspectorSection(data.buildings[building.kind].landmark === undefined ? rebuildText.section : rebuildText.lamp.section, this.words, this.progressBar);
  }

  update(building: Building, state: GameState): void {
    const newKind = building.rebuild?.toKind ?? rebuildKindFor(this.data, building.kind);
    if (newKind === null) {
      return;
    }
    const isUnderWay = building.rebuild !== undefined;
    this.progressBar.hidden = !isUnderWay;
    setFraction(this.progressBar, rebuildProgress(building));
    const cost = describeAmounts(amountsAsList(rebuildCost(this.data, building.kind, newKind), this.data), this.data);
    const secondsToGo = roundedUpToFiveSeconds(secondsToFinishRebuilding(state, this.data, building));
    setTextIfChanged(this.words, isUnderWay ? underWayWords(this.data.buildings[newKind], secondsToGo) : offerWords(this.data.buildings[newKind], cost));
  }
}

function offerWords({ displayName, housing, landmark }: BuildingDefinition, cost: string): string {
  return landmark === undefined ? rebuildText.offer(cost, displayName, housing?.residentCount ?? 0) : rebuildText.lamp.offer(cost, landmark.hearingTiles);
}

function underWayWords({ displayName, landmark }: BuildingDefinition, secondsToGo: number): string {
  return landmark === undefined ? rebuildText.underWay(displayName, secondsToGo) : rebuildText.lamp.underWay(secondsToGo);
}
