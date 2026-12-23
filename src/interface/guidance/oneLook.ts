// One look at the islands. Working out a single piece of advice asks for the
// best sites for the same building over and over, from one rule after another. The state
// does not change while it is worked out, so within one look every such
// question is answered once and remembered. The answers are forgotten when
// the look ends: nothing here outlives the state it was read from.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';

interface Look {
  readonly state: GameState;
  readonly data: GameData;
  readonly answers: Map<string, { readonly answer: unknown }>;
}

/** The look being taken now, or null between looks. */
let look: Look | null = null;

/** Works something out from the state as a single look; a look within a look is part of it. */
export function inOneLook<Answer>(state: GameState, data: GameData, workOut: () => Answer): Answer {
  if (look !== null && look.state === state && look.data === data) {
    return workOut();
  }
  const outer = look;
  look = { state, data, answers: new Map() };
  try {
    return workOut();
  } finally {
    look = outer;
  }
}

/** The answer to the question named `question`, worked out once in each look; outside a look, every time. */
export function rememberedInThisLook<Answer>(state: GameState, data: GameData, question: string, workOut: () => Answer): Answer {
  if (look === null || look.state !== state || look.data !== data) {
    return workOut();
  }
  const known = look.answers.get(question);
  if (known !== undefined) {
    return known.answer as Answer;
  }
  const answer = workOut();
  look.answers.set(question, { answer });
  return answer;
}
