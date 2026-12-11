// The three tones of goal advice (a step to take, a hitch to fix, a wait)
// and the shapes they share. Kept apart so every advice file can build
// advice without importing the others.

import type { BuildingId } from '../../simulation';
import type { Advice, AdviceId, GuidanceAction } from './adviceTypes';

export type BuildAction = Extract<GuidanceAction, { kind: 'build' }>;

/** Advice whose action is known to be of a particular kind, such as a build. */
export type AdviceWith<Action extends GuidanceAction | null> = Advice & { readonly action: Action };

export function step<Action extends GuidanceAction | null>(
  id: AdviceId,
  text: string,
  action: Action,
  subjectId: BuildingId | null = null,
): AdviceWith<Action> {
  return { id, text, tone: 'step', subjectId, action };
}

export function problem<Action extends GuidanceAction | null>(
  id: AdviceId,
  text: string,
  action: Action,
  subjectId: BuildingId | null,
): AdviceWith<Action> {
  return { id, text, tone: 'problem', subjectId, action };
}

export function waiting(id: AdviceId, text: string, subjectId: BuildingId | null = null): Advice {
  return { id, text, tone: 'waiting', subjectId, action: null };
}
