// Keeps the goal card's advice up to date: worked out about once a second, and
// at once after anything the player does or any progress (finding the best site
// for a building looks at the whole island, which is too much to do at every
// refresh). A look that needs more searching than one drawn frame has time
// for is carried on in the frames after it, a few at most, the card
// meanwhile keeping what it says.

import type { GameSession } from '../session';
import type { Advice } from './guidance/adviceTypes';
import { adviseOnCurrentGoal } from './guidance/goalGuidance';
import { ifFoundWithin } from './guidance/searchTime';

/** Advice changes slowly; once a second keeps it current at little cost. */
const adviceLifetimeMilliseconds = 1000;
const searchMillisecondsPerFrame = 5;

export class AdviceKeeper {
  private remembered: Advice | null = null;
  private rememberedAt = 0;
  /** Progress when the advice was worked out: waiting advice quotes it, so it must not lag behind the bar. */
  private rememberedProgress = 0;
  /** Something has been done since the advice was worked out. */
  private isOutOfDate = false;
  /** A look has been begun that this frame had no time to finish. */
  private isStillLooking = false;

  constructor(
    private readonly session: GameSession,
    private readonly onNewAdvice: (advice: Advice) => void,
  ) {
    // Anything the player does can change the best next step, so work it out afresh.
    session.commandSucceeded.add(() => this.forget());
    session.milestoneCompleted.add(() => this.forget());
    session.frameAdvanced.add(() => {
      if (this.isStillLooking) {
        this.lookAgain();
      }
    });
  }

  get advice(): Advice {
    if (this.remembered === null) {
      return this.adopt(adviseOnCurrentGoal(this.session.state, this.session.gameData));
    }
    const isDue = this.isOutOfDate || performance.now() - this.rememberedAt > adviceLifetimeMilliseconds || this.progress() !== this.rememberedProgress;
    if (isDue && !this.isStillLooking) {
      this.lookAgain();
    }
    return this.remembered;
  }

  forget(): void {
    this.isOutOfDate = true;
  }

  /** Works the advice out afresh, or as much of it as one frame has time for. */
  private lookAgain(): void {
    const found = ifFoundWithin(searchMillisecondsPerFrame, () => adviseOnCurrentGoal(this.session.state, this.session.gameData));
    this.isStillLooking = found === null;
    if (found !== null) {
      this.adopt(found);
    }
  }

  private adopt(advice: Advice): Advice {
    this.remembered = advice;
    this.rememberedAt = performance.now();
    this.rememberedProgress = this.progress();
    this.isOutOfDate = false;
    this.onNewAdvice(advice);
    return advice;
  }

  private progress(): number {
    return Math.floor(this.session.state.progression.currentMilestoneProgress?.achieved ?? 0);
  }
}
