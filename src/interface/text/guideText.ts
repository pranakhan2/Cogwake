// The guide: the company surveyor who gives the player advice on the goal
// card, in the inspectors and in her welcome. Her name lives here and only
// here, so she can be renamed in one place. Her portraits are cut from her
// character sheet (see docs/ART_GUIDE.md).

import type { GuideExpression } from '../art';

const title = 'Miss';
const givenName = 'Ada';
const familyName = 'Brasswick';

export const guideCharacter = {
  /** "Miss Ada Brasswick": how the interface introduces her. */
  fullName: `${title} ${givenName} ${familyName}`,
  /** "Miss Brasswick": how she is named above her advice. */
  formalName: `${title} ${familyName}`,
  /** "Ada Brasswick": how she introduces herself. */
  ownName: `${givenName} ${familyName}`,
  role: 'company surveyor',
} as const;

const expressionWords: Readonly<Record<GuideExpression, string>> = {
  smirk: 'with a knowing smile',
  laugh: 'laughing with delight',
  thinking: 'thinking, a finger to her chin',
};

export const guideText = {
  /** Alt text for her portrait, so a screen reader knows who is speaking and how. */
  portraitAlt: (expression: GuideExpression) => `${guideCharacter.fullName}, ${expressionWords[expression]}`,
  fullFigureAlt: `${guideCharacter.fullName}, ${guideCharacter.role}, with her survey case`,

  welcomeTitle: 'How do you do',
  welcomeLines: [
    `${guideCharacter.ownName}, ${guideCharacter.role}. I have measured every inch of this island, and it is yours to build on.`,
    'I keep a card in the corner with the next step. Tap it and I shall show you where.',
    'It is only advice, mind. You are the one in charge.',
  ],
  welcomeButton: 'Show me round',

  /** Said on the celebration card when a goal is reached; one per goal, in turn. */
  goalReachedLines: [
    'Right on schedule. I checked my watch.',
    'Splendid. That goes in the survey twice.',
    'There. I told you it would fit.',
    'Very tidy indeed. The board will be insufferable about it.',
    'Oh, well done. I may have to sharpen my pencil.',
  ],
} as const;

/** Her line for the goal just reached, varied by how many goals came before it. */
export function goalReachedLine(goalsReachedBefore: number): string {
  const lines = guideText.goalReachedLines;
  return lines[goalsReachedBefore % lines.length] ?? lines[0];
}
