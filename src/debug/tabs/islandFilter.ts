// The island choice offered above most debug tables: "all islands" or one.

import type { GameState } from '../../simulation';
import { islandsOf } from '../state/stateAccess';
import { choiceField, type Choice } from '../window/dom';

export function islandChoices(state: GameState): Choice<string>[] {
  return [{ value: 'all', label: 'All islands' }, ...islandsOf(state).map((island) => ({ value: island.id, label: island.name }))];
}

/** A choice of island that keeps its list in step with the islands in the world. */
export class IslandFilter {
  value = 'all';
  private readonly field: ReturnType<typeof choiceField<string>>;

  constructor(state: GameState, onChange: () => void) {
    this.field = choiceField('Island', islandChoices(state), 'all', (value) => {
      this.value = value;
      onChange();
    });
  }

  get element(): HTMLElement {
    return this.field.element;
  }

  refreshChoices(state: GameState): void {
    this.field.setChoices(islandChoices(state));
  }
}
