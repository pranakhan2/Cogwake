// The inspector section that tells the player what to do next with the
// building in front of them: a producer that cannot deliver says why and
// offers the fix (the same advice the goal card would give), with the
// guide's thoughtful face beside it so it is clear who is speaking.

import type { Building } from '../../simulation';
import { button, element, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { GuidePortrait } from '../guide/GuidePortrait';
import type { Advice } from '../guidance/adviceTypes';
import type { InterfaceContext } from '../InterfaceContext';
import { guidanceText, inspectionLabels } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection } from './Inspector';

/** Working out a fix looks at the whole island, so once a second is enough. */
const fixLifetimeMilliseconds = 1000;

/** On a producer whose goods nobody collects, or whose posts are empty: the fix, one tap away. */
export class FixSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly advice = element('p', 'status-line status-line--warning');
  private readonly showMe: HTMLButtonElement;
  private shownAdvice: Advice | null = null;
  private workedOutAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly context: InterfaceContext) {
    this.showMe = button('action-button is-primary', [guidanceText.showMe, glyph('arrow')], () => this.follow());
    this.showMe.dataset.testid = 'fix-it';
    const portrait = new GuidePortrait('fix-box', 'thinking');
    this.element = inspectorSection(inspectionLabels.fixTitle, element('div', 'guide-says', portrait.element, this.advice), this.showMe);
    this.element.classList.add('guidance-section');
    this.element.hidden = true;
  }

  update(building: Building): void {
    const now = performance.now();
    if (now - this.workedOutAt < fixLifetimeMilliseconds) {
      return;
    }
    this.workedOutAt = now;
    this.shownAdvice = this.context.guide.adviceForBuilding(building);
    setVisible(this.element, this.shownAdvice !== null);
    if (this.shownAdvice !== null) {
      setTextIfChanged(this.advice, this.shownAdvice.text);
      setVisible(this.showMe, this.shownAdvice.action !== null);
    }
  }

  private follow(): void {
    if (this.shownAdvice !== null) {
      this.context.guide.follow(this.shownAdvice);
      this.workedOutAt = Number.NEGATIVE_INFINITY;
    }
  }
}
