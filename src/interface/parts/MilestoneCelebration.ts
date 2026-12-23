// Celebrates each completed milestone with a card that names what it
// unlocked, with the guide laughing beside a line of her own, and the last
// milestone of each chapter with a screen that closes it.

import type { MilestoneDefinition, MilestoneId } from '../../game-data';
import { chainOf, chapterStandingOf } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { button, element, iconImage } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { GuidePortrait } from '../guide/GuidePortrait';
import type { InterfaceContext } from '../InterfaceContext';
import { chapterEndingFor, goalReachedLine, milestoneText, milestoneWords } from '../text';

const celebrationLifetimeMilliseconds = 5200;
const leavingAnimationMilliseconds = 300;

export class MilestoneCelebration {
  /** Holds the celebration card; empty, and transparent to taps, the rest of the time. */
  readonly element = element('div', 'celebration-slot');
  private hideTimeout = 0;

  constructor(private readonly context: InterfaceContext) {
    context.session.milestoneCompleted.add((milestone) => this.celebrate(milestone));
  }

  celebrate(milestone: MilestoneDefinition): void {
    const { state, gameData } = this.context.session;
    const standing = chapterStandingOf(state, gameData, milestone.id);
    if (standing !== null && standing.goalNumber === standing.goalsInChapter) {
      this.showChapterEnding(milestone.id);
    } else {
      this.showCard(milestone);
    }
  }

  showChapterEnding(milestoneId: MilestoneId): void {
    const { state, gameData } = this.context.session;
    const isLastGoal = chainOf(state, gameData).at(-1)?.id === milestoneId;
    const ending = chapterEndingFor(milestoneId, isLastGoal);
    const modals = this.context.modals;
    modals.open({
      className: 'completion-screen',
      children: [
        element('div', 'completion-screen__medal', glyph('star')),
        element('h2', 'modal-title', ending.title),
        element('p', 'modal-body', ending.body),
        element(
          'div',
          'modal-actions',
          button('action-button is-primary', milestoneText.finaleKeepPlaying, () => modals.close()),
        ),
      ],
      onDismiss: () => modals.close(),
    });
  }

  /** Removes the celebration card at once, if one is showing. */
  dismissCard(): void {
    window.clearTimeout(this.hideTimeout);
    this.element.replaceChildren();
  }

  private showCard(milestone: MilestoneDefinition): void {
    const card = button('panel celebration-card', this.cardContents(milestone), () => this.hide(card));
    card.dataset.testid = 'milestone-celebration';
    card.classList.add('takes-pointer');
    this.element.replaceChildren(card);
    window.clearTimeout(this.hideTimeout);
    this.hideTimeout = window.setTimeout(() => this.hide(card), celebrationLifetimeMilliseconds);
  }

  private cardContents(milestone: MilestoneDefinition): HTMLElement[] {
    const data = this.context.session.gameData;
    const unlockedNames = milestone.unlocksBuildings.map((kind) => data.buildings[kind].displayName);
    const unlockedPictures = milestone.unlocksBuildings.map((kind) =>
      iconImage(buildingPictureUrl(kind), 'celebration-card__picture'),
    );
    const goalsReachedBefore = data.milestones.findIndex((each) => each.id === milestone.id);
    return [
      new GuidePortrait('celebration', 'laugh').element,
      element(
        'span',
        'celebration-card__text',
        element('span', 'celebration-card__heading', milestoneText.completedHeading),
        element('span', 'celebration-card__title', milestoneWords[milestone.id].title),
        element('span', 'celebration-card__guide-line', goalReachedLine(goalsReachedBefore)),
        element(
          'span',
          'celebration-card__unlocked',
          unlockedNames.length > 0 ? milestoneText.unlocked(unlockedNames.join(', ')) : milestoneText.nothingUnlocked,
        ),
      ),
      ...unlockedPictures,
    ];
  }

  private hide(card: HTMLElement): void {
    card.classList.add('is-leaving');
    window.setTimeout(() => card.remove(), leavingAnimationMilliseconds);
  }
}
