// The building blocks of the debug window's tabs. Each tab is a column of
// sections; each section has a heading (tap to fold it away) and refreshes
// itself only while its tab is visible and it is unfolded. New systems (the
// hand-drawn railway, roads) add a section to a tab's list in tabCatalogue.

import type { DebugContext } from '../DebugContext';
import { element } from '../window/dom';

export interface DebugSection {
  readonly title: string;
  readonly element: HTMLElement;
  /** Brings the section up to date; must only touch the DOM where something changed. */
  refresh(): void;
}

export type DebugSectionFactory = (context: DebugContext) => DebugSection;

export interface DebugTabDefinition {
  readonly id: string;
  readonly title: string;
  /** Shown instead of the title when the window is narrow (a phone, a side sheet). */
  readonly shortTitle: string;
  /** How often the tab refreshes while it is shown. */
  readonly refreshIntervalMilliseconds: number;
  readonly sections: readonly DebugSectionFactory[];
}

/** A tab built from its sections, each in a foldable <details>. */
export class DebugTab {
  readonly element = element('div', 'debug-tab');
  private readonly folds: Array<{ readonly details: HTMLDetailsElement; readonly section: DebugSection }>;

  constructor(
    readonly definition: DebugTabDefinition,
    context: DebugContext,
  ) {
    this.folds = definition.sections.map((createSection) => {
      const section = createSection(context);
      const details = element('details', 'debug-section', element('summary', 'debug-section__title', section.title), section.element);
      details.open = true;
      // Refresh at once on unfolding, so the section never shows stale figures.
      details.addEventListener('toggle', () => details.open && section.refresh());
      return { details, section };
    });
    this.element.append(...this.folds.map((fold) => fold.details));
  }

  refresh(): void {
    for (const fold of this.folds) {
      if (fold.details.open) {
        fold.section.refresh();
      }
    }
  }
}
