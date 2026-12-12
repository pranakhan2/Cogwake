// Pairs the goods that left holders (sources) with the goods that arrived at
// others (destinations), for one resource on one island, wherever it can be
// told which went where:
//
// 1. Known partners first: a cart and the places its job names, a train and
//    the station it stands at, a ship and its harbour. Several carts moving
//    five units each in one tick still pair with the right places.
// 2. Equal amounts that match one to one.
// 3. A single source shared between several destinations, or several sources
//    feeding a single destination.
//
// Whatever is left over is ambiguous; the caller decides what to call it.

import type { MovementEnd } from './holdingsSnapshot';

/** Changes smaller than this are floating-point dust, not goods. */
export const negligibleAmount = 1e-6;

/** One holder's net change in one resource, as goods still to be accounted for. */
export interface Change {
  readonly end: MovementEnd;
  /** Holders it trades with directly (see HolderSnapshot.partnerKeys), from both snapshots. */
  readonly partnerKeys: ReadonlySet<string>;
  remaining: number;
}

export type PairFound = (source: Change, destination: Change, amount: number) => void;

/** Pairs sources with destinations where it is unambiguous, reducing each change's `remaining`. */
export function pairChanges(sources: Change[], destinations: Change[], onPair: PairFound): void {
  const move = (source: Change, destination: Change) => {
    const amount = Math.min(source.remaining, destination.remaining);
    source.remaining -= amount;
    destination.remaining -= amount;
    onPair(source, destination, amount);
  };
  pairKnownPartners(sources, destinations, move);
  pairEqualAmounts(sources, destinations, move);
  const sourcesLeft = sources.filter(isLeft);
  const destinationsLeft = destinations.filter(isLeft);
  const [singleSource] = sourcesLeft;
  const [singleDestination] = destinationsLeft;
  if (sourcesLeft.length === 1 && singleSource !== undefined) {
    destinationsLeft.forEach((destination) => move(singleSource, destination));
  } else if (destinationsLeft.length === 1 && singleDestination !== undefined) {
    sourcesLeft.forEach((source) => move(source, singleDestination));
  }
}

type Move = (source: Change, destination: Change) => void;

function pairKnownPartners(sources: Change[], destinations: Change[], move: Move): void {
  for (const source of sources) {
    for (const destination of destinations) {
      if (isLeft(source) && isLeft(destination) && arePartners(source, destination)) {
        move(source, destination);
      }
    }
  }
}

function pairEqualAmounts(sources: Change[], destinations: Change[], move: Move): void {
  for (const source of sources) {
    const equal = destinations.filter((destination) => isLeft(destination) && sameAmount(destination, source));
    const equalSources = sources.filter((other) => isLeft(other) && sameAmount(other, source));
    const [only] = equal;
    if (equal.length === 1 && equalSources.length === 1 && only !== undefined) {
      move(source, only);
    }
  }
}

function arePartners(first: Change, second: Change): boolean {
  return first.partnerKeys.has(second.end.key) || second.partnerKeys.has(first.end.key);
}

export function isLeft(change: Change): boolean {
  return change.remaining > negligibleAmount;
}

function sameAmount(first: Change, second: Change): boolean {
  return Math.abs(first.remaining - second.remaining) <= negligibleAmount;
}
