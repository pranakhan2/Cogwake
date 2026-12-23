// The part of a cottage's panel about rebuilding it as a townhouse: what it
// costs and gives, and, once the work is under way, how long it has left.

import type { GameData } from '../../game-data';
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

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(rebuildText.section, this.words, this.progressBar);
  }

  update(building: Building, state: GameState): void {
    const newKind = building.rebuild?.toKind ?? rebuildKindFor(this.data, building.kind);
    if (newKind === null) {
      return;
    }
    const { displayName, housing } = this.data.buildings[newKind];
    const isUnderWay = building.rebuild !== undefined;
    this.progressBar.hidden = !isUnderWay;
    setFraction(this.progressBar, rebuildProgress(building));
    const cost = describeAmounts(amountsAsList(rebuildCost(this.data, building.kind, newKind), this.data), this.data);
    setTextIfChanged(
      this.words,
      isUnderWay
        ? rebuildText.underWay(displayName, roundedUpToFiveSeconds(secondsToFinishRebuilding(state, this.data, building)))
        : rebuildText.offer(cost, displayName, housing?.residentCount ?? 0),
    );
  }
}
