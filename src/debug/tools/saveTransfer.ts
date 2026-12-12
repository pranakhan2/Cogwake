// Moving a game in and out of the debug window as text: the save as JSON to
// copy, and a pasted save to continue from. A pasted save becomes the
// autosave and the page reloads into it, because the world view and the
// interface are built for one world and cannot swap it in place.

import { writeAutosave, type GameSession } from '../../session';
import type { LoadProblem } from '../../simulation';
import { loadGameFromJson, saveGameToJson } from '../state/simulationQueries';

export function saveAsText(session: GameSession): string {
  return saveGameToJson(session.state);
}

const loadProblems: Record<LoadProblem, string> = {
  notJson: 'That text is not JSON.',
  notASaveFile: 'That JSON is not a Loopwright Isles save.',
  unsupportedVersion: 'That save is from a version of the game this build cannot read.',
  tooOldToConvert: 'That save is from before hand-drawn railways, and its buildings do not fit the new land.',
};

/** Returns a problem to show, or reloads the page into the pasted save (and does not return). */
export function continueFromPastedSave(session: GameSession, json: string): string {
  const result = loadGameFromJson(json.trim(), session.gameData);
  if (!result.loaded) {
    return loadProblems[result.problem];
  }
  // Stop this game saving itself over the pasted one as the page unloads.
  session.abandonWithoutSaving();
  writeAutosave(result.state);
  const address = new URL(window.location.href);
  for (const parameter of ['seed', 'preview', 'scenario']) {
    address.searchParams.delete(parameter);
  }
  window.location.replace(address.toString());
  return 'Loading the pasted save…';
}
