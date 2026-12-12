// The goal card, always on screen: which goal this is, its title and one
// line about it, a progress bar, the guide's advice for the next step (a
// tap carries it out, or takes the player to what is stuck), and what the
// goal unlocks. Once every goal is reached it says so. The guide's portrait
// sits at the card's edge, her face following the advice: see guideExpression.

import type { MilestoneDefinition } from '../../game-data';
import { completedGoalCount, currentMilestone } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { element, iconImage, replaceChildrenIfChanged, setFraction, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import { guideExpressionFor } from '../guide/guideExpression';
import { GuidePortrait } from '../guide/GuidePortrait';
import type { Advice } from '../guidance/adviceTypes';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { guidanceText, guideCharacter, milestoneText, milestoneWords } from '../text';

const adviceHeadings: Readonly<Record<Advice['tone'], string>> = {
  step: guidanceText.heading,
  problem: guidanceText.problemHeading,
  waiting: guidanceText.waitingHeading,
};

/** How long the guide keeps laughing on the card after a goal is reached, about as long as the celebration card shows. */
const laughAfterGoalMilliseconds = 6000;

export class MilestoneBanner implements LivePart {
  readonly element = element('section', 'panel milestone-banner');
  private readonly stepLabel = element('span', 'milestone-banner__step');
  private readonly title = element('h2', 'milestone-banner__title');
  private readonly description = element('p', 'milestone-banner__description');
  private readonly progressBar = element('div', 'progress-bar milestone-banner__bar');
  private readonly progressLabel = element('span', 'milestone-banner__count');
  private readonly portrait = new GuidePortrait('goal-card', 'smirk');
  private readonly adviceHeading = element('span', 'goal-advice__heading');
  private readonly adviceText = element('span', 'goal-advice__text');
  private readonly adviceButton: HTMLButtonElement;
  private readonly unlocks = element('div', 'milestone-banner__unlocks');
  private shownAdvice: Advice | null = null;
  private laughingUntil = Number.NEGATIVE_INFINITY;

  constructor(private readonly context: InterfaceContext) {
    context.session.milestoneCompleted.add(() => {
      this.laughingUntil = performance.now() + laughAfterGoalMilliseconds;
    });
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'milestone-banner';
    this.progressBar.append(element('span', 'progress-bar__fill'));
    this.adviceButton = element(
      'button',
      'goal-advice',
      element(
        'span',
        'goal-advice__words',
        element('span', 'goal-advice__byline', element('span', 'goal-advice__speaker', guideCharacter.formalName), this.adviceHeading),
        this.adviceText,
      ),
      element('span', 'goal-advice__arrow', glyph('arrow')),
    );
    this.adviceButton.type = 'button';
    this.adviceButton.dataset.testid = 'goal-advice';
    this.adviceButton.addEventListener('click', () => this.followAdvice());
    this.element.append(
      element(
        'div',
        'milestone-banner__summary',
        element('div', 'milestone-banner__medal', glyph('star')),
        element(
          'div',
          'milestone-banner__text',
          element('div', 'milestone-banner__heading', this.stepLabel, this.progressLabel),
          this.title,
          this.description,
          this.progressBar,
        ),
      ),
      element('div', 'milestone-banner__advice-row', this.portrait.element, this.adviceButton),
      this.unlocks,
    );
  }

  refresh(): void {
    const { state, gameData } = this.context.session;
    const milestone = currentMilestone(state, gameData);
    this.refreshAdvice();
    if (milestone === null) {
      setTextIfChanged(this.stepLabel, '');
      setTextIfChanged(this.title, milestoneText.allComplete);
      setTextIfChanged(this.description, milestoneText.allCompleteDescription);
      setTextIfChanged(this.progressLabel, '');
      setFraction(this.progressBar, 1);
      setVisible(this.unlocks, false);
      return;
    }
    const progress = state.progression.currentMilestoneProgress ?? { achieved: 0, required: 1 };
    const completedCount = completedGoalCount(state, gameData);
    const words = milestoneWords[milestone.id];
    setTextIfChanged(this.stepLabel, milestoneText.step(completedCount + 1, gameData.milestones.length));
    setTextIfChanged(this.title, words.title);
    setTextIfChanged(this.description, words.description(progress.required));
    const isYesOrNo = progress.required === 1;
    setTextIfChanged(this.progressLabel, isYesOrNo ? '' : milestoneText.progress(Math.floor(progress.achieved), progress.required));
    setFraction(this.progressBar, progress.achieved / progress.required);
    this.refreshUnlocks(milestone);
  }

  private refreshAdvice(): void {
    const advice = this.context.guide.advice;
    if (advice.id !== this.shownAdvice?.id) {
      this.portrait.speak();
    }
    this.shownAdvice = advice;
    this.portrait.show(guideExpressionFor(advice, performance.now() < this.laughingUntil));
    const hasNothingToShow = advice.action === null && advice.subjectId === null;
    this.adviceButton.className = `goal-advice goal-advice--${advice.tone}`;
    this.adviceButton.disabled = hasNothingToShow;
    this.adviceButton.dataset.adviceId = advice.id;
    setTextIfChanged(this.adviceHeading, adviceHeadings[advice.tone]);
    setTextIfChanged(this.adviceText, advice.text);
  }

  private refreshUnlocks(milestone: MilestoneDefinition): void {
    const data = this.context.session.gameData;
    setVisible(this.unlocks, true);
    replaceChildrenIfChanged(this.unlocks, milestone.id, () => {
      const label = element('span', 'milestone-banner__unlocks-label', milestoneText.unlocks);
      if (milestone.unlocksBuildings.length === 0) {
        return [label, element('span', 'milestone-banner__unlock', milestoneText.unlocksNothing)];
      }
      return [
        label,
        ...milestone.unlocksBuildings.map((kind) =>
          element(
            'span',
            'milestone-banner__unlock',
            iconImage(buildingPictureUrl(kind), 'milestone-banner__unlock-picture'),
            data.buildings[kind].displayName,
          ),
        ),
      ];
    });
  }

  private followAdvice(): void {
    if (this.shownAdvice !== null) {
      this.context.guide.follow(this.shownAdvice);
    }
  }
}
