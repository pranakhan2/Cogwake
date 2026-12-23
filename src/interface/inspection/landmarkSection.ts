// The part of a landmark's panel that says whom it serves: how many homes
// hear it, and what that does for the people in them.

import type { GameData } from '../../game-data';
import { homesHearing, isComplete, type Building, type GameState } from '../../simulation';
import { clockText, percentOf } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection, StatusLine } from './Inspector';

export class LandmarkSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly homes = new StatusLine();

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(clockText.heading, this.homes.element);
  }

  update(building: Building, state: GameState): void {
    const landmark = this.data.buildings[building.kind].landmark;
    if (landmark === undefined || !isComplete(building)) {
      return;
    }
    const homes = homesHearing(state, this.data, building).length;
    this.homes.set(clockText.homesInHearing(homes, percentOf(landmark.workHurry)), homes > 0 ? 'good' : 'normal');
  }
}
