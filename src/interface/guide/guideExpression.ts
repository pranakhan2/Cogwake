// Which face the guide pulls for what she is saying: her knowing smirk for
// a step to take or a wait, a thoughtful look for a hitch, and a delighted
// laugh when a goal has just been reached or every goal is done. Kept pure
// so the choice can be tested without a page.

import type { GuideExpression } from '../art';
import type { Advice, AdviceId } from '../guidance/adviceTypes';

/** Waits that are really something stuck: nothing will change until the player acts. */
const puzzlingWaits: ReadonlySet<AdviceId> = new Set<AdviceId>(['settlersHeldBack']);

/** Praise rather than advice: there is nothing left to do but enjoy it. */
const praise: ReadonlySet<AdviceId> = new Set<AdviceId>(['allGoalsReached']);

export function guideExpressionFor(advice: Pick<Advice, 'id' | 'tone'>, isCelebratingAGoal: boolean): GuideExpression {
  if (isCelebratingAGoal || praise.has(advice.id)) {
    return 'laugh';
  }
  if (advice.tone === 'problem' || puzzlingWaits.has(advice.id)) {
    return 'thinking';
  }
  return 'smirk';
}
