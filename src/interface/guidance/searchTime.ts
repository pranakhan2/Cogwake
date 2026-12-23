// How long the goal card may go on searching before the next frame is drawn.
// Its advice is a plain question with a plain answer, but some answers take
// searching: dozens of drags for a side loop, the way to every site on an
// island. Asked plainly, all of it is done at once. Asked with
// `ifFoundWithin`, the look is dropped as soon as its searching has used up
// the time allowed, and asked again in the next frame; whatever was found
// is remembered (rememberedSearches, travelReach), so each look gets
// farther and the last one gives the same answer one long look would have.

/** Thrown out of a look whose searching time is used up. */
class StillLooking extends Error {}

/** Searching time left to the look being taken, in milliseconds; null if it may take as long as it needs. */
let millisecondsLeft: number | null = null;

/** What `workOut` comes to, or null if it takes more than this much searching: ask again to carry on. */
export function ifFoundWithin<Answer>(milliseconds: number, workOut: () => Answer): Answer | null {
  try {
    return withTimeLeft(milliseconds, workOut);
  } catch (problem) {
    if (problem instanceof StillLooking) {
      return null;
    }
    throw problem;
  }
}

/**
 * Does one piece of searching, never broken off itself, and gives up the
 * look after it if the time is used up. The piece must have stored what it
 * found, or the next look would have to begin it again.
 */
export function searchingFor<Found>(search: () => Found): Found {
  const left = millisecondsLeft;
  if (left === null) {
    return search();
  }
  const startedAt = performance.now();
  const found = withTimeLeft(null, search);
  millisecondsLeft = left - (performance.now() - startedAt);
  if (millisecondsLeft <= 0) {
    throw new StillLooking();
  }
  return found;
}

function withTimeLeft<Answer>(milliseconds: number | null, workOut: () => Answer): Answer {
  const outer = millisecondsLeft;
  millisecondsLeft = milliseconds;
  try {
    return workOut();
  } finally {
    millisecondsLeft = outer;
  }
}
