// The one goal on screen: the current milestone's title, its one-line
// description and a progress bar. Once the chain is complete it says so.

import { currentMilestone } from '../../simulation';
import { element, setFraction, setTextIfChanged } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { milestoneText } from '../text';

export class MilestoneBanner implements LivePart {
  readonly element = element('section', 'panel milestone-banner');
  private readonly stepLabel = element('span', 'milestone-banner__step');
  private readonly title = element('h2', 'milestone-banner__title');
  private readonly description = element('p', 'milestone-banner__description');
  private readonly progressBar = element('div', 'progress-bar milestone-banner__bar');
  private readonly progressLabel = element('span', 'milestone-banner__count');

  constructor(private readonly context: InterfaceContext) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'milestone-banner';
    this.progressBar.append(element('span', 'progress-bar__fill'));
    this.element.append(
      element('div', 'milestone-banner__medal', glyph('star')),
      element(
        'div',
        'milestone-banner__text',
        element('div', 'milestone-banner__heading', this.stepLabel, this.progressLabel),
        this.title,
        this.description,
        this.progressBar,
      ),
    );
  }

  refresh(): void {
    const { state, gameData } = this.context.session;
    const milestone = currentMilestone(state, gameData);
    const completedCount = state.progression.completedMilestoneIds.length;
    if (milestone === null) {
      setTextIfChanged(this.stepLabel, milestoneText.heading);
      setTextIfChanged(this.title, milestoneText.allComplete);
      setTextIfChanged(this.description, milestoneText.allCompleteDescription);
      setTextIfChanged(this.progressLabel, '');
      setFraction(this.progressBar, 1);
      return;
    }
    const progress = state.progression.currentMilestoneProgress ?? { achieved: 0, required: 1 };
    setTextIfChanged(this.stepLabel, `${milestoneText.heading} ${completedCount + 1} of ${gameData.milestones.length}`);
    setTextIfChanged(this.title, milestone.title);
    setTextIfChanged(this.description, milestone.description);
    const isYesOrNo = progress.required === 1;
    setTextIfChanged(
      this.progressLabel,
      isYesOrNo ? '' : milestoneText.progress(Math.floor(progress.achieved), progress.required),
    );
    setFraction(this.progressBar, progress.achieved / progress.required);
  }
}
