// The shape every inspector shares (building, train line, sea route,
// worker) and the small pieces they are built from: a heading, titled
// sections and a row of actions.

import { button, element, setTextIfChanged, type Child } from '../dom/elements';
import { glyph, type GlyphName } from '../dom/glyphs';

export interface Inspector {
  readonly element: HTMLElement;
  /** Buttons kept in view below the scrolling body; null when there are none. */
  readonly actions: HTMLElement | null;
  /** Updates the shown values; returns false once the inspected thing no longer exists. */
  refresh(): boolean;
  /** True once the inspected thing has changed shape (a construction site finished) and wants a fresh inspector. */
  needsRebuilding?(): boolean;
}

export class InspectorHeading {
  readonly element: HTMLElement;
  private readonly title = element('h2', 'inspector-heading__title');
  private readonly subtitle = element('p', 'inspector-heading__subtitle');

  constructor(picture: Element) {
    this.element = element(
      'header',
      'inspector-heading',
      element('span', 'inspector-heading__picture', picture),
      element('div', 'inspector-heading__text', this.title, this.subtitle),
    );
  }

  set(title: string, subtitle: string): void {
    setTextIfChanged(this.title, title);
    setTextIfChanged(this.subtitle, subtitle);
  }
}

/** A titled block of the inspector body. */
export function inspectorSection(label: string, ...content: Child[]): HTMLElement {
  return element('section', 'inspector-section', element('h3', 'inspector-section__label', label), ...content);
}

export interface InspectorAction {
  readonly label: string;
  readonly glyph: GlyphName;
  readonly style: 'primary' | 'plain' | 'destructive';
  readonly onPress: () => void;
  readonly testId: string;
}

export function inspectorActions(actions: readonly InspectorAction[]): HTMLElement {
  const styleClasses = { primary: 'is-primary', plain: '', destructive: 'is-destructive-quiet' } as const;
  return element(
    'div',
    'inspector-actions',
    ...actions.map((action) => {
      const actionButton = button(`action-button ${styleClasses[action.style]}`, [glyph(action.glyph), action.label], action.onPress);
      actionButton.dataset.testid = action.testId;
      return actionButton;
    }),
  );
}

/** A line of plain text that can be updated in place, with an optional tone for warnings. */
export class StatusLine {
  readonly element = element('p', 'status-line');

  set(text: string, tone: 'normal' | 'good' | 'warning' = 'normal'): void {
    setTextIfChanged(this.element, text);
    const className = `status-line status-line--${tone}`;
    if (this.element.className !== className) {
      this.element.className = className;
    }
  }
}
