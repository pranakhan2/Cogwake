// Works out the movement log for one step of the world by comparing two
// holdings snapshots. Nothing in the simulation reports movements, so this
// reads them off the changes:
//
// 1. Changes the snapshot can explain on its own come first: a producer whose
//    cycle count rose produced its recipe's outputs; one that started a cycle
//    consumed its inputs; a cottage whose fed time jumped up ate a unit.
//    These are taken out of the holder's change, so what is left is goods
//    that moved.
// 2. What is left is paired per resource and island: decreases (sources) with
//    increases (destinations). Equal amounts that match one to one pair
//    first. Then a single source shared between several destinations, or
//    several sources feeding a single destination, pairs unambiguously.
//    When several sources and several destinations remain, which went where
//    cannot be told; each is logged as "moved" with the other end unknown.
// 3. Unpaired leftovers: a decrease while a new construction site appeared
//    was its payment; an increase while a building disappeared was its
//    refund; otherwise goods were lost or appeared (or a debug tool did it).
//
// Limits: only net changes are seen. Goods that enter and leave the same
// holder within one comparison cancel out and are invisible, and a
// comparison over several ticks merges their movements.

import type { ResourceKind } from '../../game-data';
import type { HolderSnapshot, HoldingsSnapshot, MovementEnd } from './holdingsSnapshot';
import type { Movement, MovementCause, MovementKind } from './movementTypes';

/** Changes smaller than this are floating-point dust, not goods. */
const negligibleAmount = 1e-6;

interface Change {
  readonly end: MovementEnd;
  remaining: number;
}

export function describeMovementsBetween(
  before: HoldingsSnapshot,
  after: HoldingsSnapshot,
  cause: MovementCause = 'simulation',
): Movement[] {
  const movements: Movement[] = [];
  const record = (kind: MovementKind, resource: ResourceKind, amount: number, from: MovementEnd | null, to: MovementEnd | null) => {
    if (amount > negligibleAmount) {
      movements.push({ tick: after.tick, kind, resource, amount, from, to });
    }
  };
  const decreases = new Map<string, Change[]>();
  const increases = new Map<string, Change[]>();

  for (const key of new Set([...before.holders.keys(), ...after.holders.keys()])) {
    const earlier = before.holders.get(key);
    const later = after.holders.get(key);
    const changes = netChangesOf(earlier, later);
    const islandId = later?.islandId ?? earlier?.islandId ?? null;
    const asSource = withIsland(endOf(earlier ?? later), islandId);
    const asDestination = withIsland(endOf(later ?? earlier), islandId);
    explainProductionAndEating(earlier, later, changes, asSource, asDestination, record);
    for (const [resource, change] of changes) {
      if (Math.abs(change) <= negligibleAmount) {
        continue;
      }
      const group = `${resource}|${islandId ?? 'sea'}`;
      const target = change < 0 ? decreases : increases;
      const list = target.get(group) ?? [];
      list.push({ end: change < 0 ? asSource : asDestination, remaining: Math.abs(change) });
      target.set(group, list);
    }
  }

  const newSite = onlyItem([...after.holders.values()].filter((holder) => holder.role === 'constructionSite' && !before.holders.has(holder.key)));
  const removedBuilding = onlyItem(
    [...before.holders.values()].filter((holder) => holder.role !== 'train' && holder.role !== 'ship' && !after.holders.has(holder.key)),
  );
  for (const group of new Set([...decreases.keys(), ...increases.keys()])) {
    const resource = group.split('|')[0] as ResourceKind;
    const sources = decreases.get(group) ?? [];
    const destinations = increases.get(group) ?? [];
    pairChanges(sources, destinations, (source, destination, amount) =>
      record(kindOfPairedMove(source, destination), resource, amount, source, destination),
    );
    const bothSidesLeft = sources.some(isLeft) && destinations.some(isLeft);
    for (const source of sources.filter(isLeft)) {
      const kind = bothSidesLeft ? 'moved' : unpairedDecreaseKind(cause, newSite, source.end);
      record(kind, resource, source.remaining, source.end, kind === 'paidForConstruction' ? endOf(newSite) : null);
    }
    for (const destination of destinations.filter(isLeft)) {
      const kind = bothSidesLeft ? 'moved' : unpairedIncreaseKind(cause, removedBuilding);
      record(kind, resource, destination.remaining, kind === 'refunded' ? endOf(removedBuilding) : null, destination.end);
    }
  }
  return movements;
}

function netChangesOf(earlier: HolderSnapshot | undefined, later: HolderSnapshot | undefined): Map<ResourceKind, number> {
  const changes = new Map<ResourceKind, number>();
  for (const [resource, amount] of Object.entries(later?.amounts ?? {}) as Array<[ResourceKind, number]>) {
    changes.set(resource, amount);
  }
  for (const [resource, amount] of Object.entries(earlier?.amounts ?? {}) as Array<[ResourceKind, number]>) {
    changes.set(resource, (changes.get(resource) ?? 0) - amount);
  }
  return changes;
}

type Recorder = (kind: MovementKind, resource: ResourceKind, amount: number, from: MovementEnd | null, to: MovementEnd | null) => void;

/** Records what the producer made and used and what the cottage ate, and takes it out of the holder's change. */
function explainProductionAndEating(
  earlier: HolderSnapshot | undefined,
  later: HolderSnapshot | undefined,
  changes: Map<ResourceKind, number>,
  asSource: MovementEnd,
  asDestination: MovementEnd,
  record: Recorder,
): void {
  const wasProducing = earlier?.production ?? null;
  const isProducing = later?.production ?? null;
  if (wasProducing !== null && isProducing !== null) {
    const cyclesFinished = Math.max(0, isProducing.completedCycles - wasProducing.completedCycles);
    // A cycle takes its inputs when it starts, so the starts are the finishes plus any newly started cycle.
    const cyclesStarted = Math.max(
      0,
      cyclesFinished + Number(isProducing.inputsTakenForCurrentCycle) - Number(wasProducing.inputsTakenForCurrentCycle),
    );
    for (const [resource, perCycle] of Object.entries(isProducing.recipe.outputs) as Array<[ResourceKind, number]>) {
      record('produced', resource, perCycle * cyclesFinished, null, asDestination);
      changes.set(resource, (changes.get(resource) ?? 0) - perCycle * cyclesFinished);
    }
    for (const [resource, perCycle] of Object.entries(isProducing.recipe.inputs) as Array<[ResourceKind, number]>) {
      record('consumed', resource, perCycle * cyclesStarted, asSource, null);
      changes.set(resource, (changes.get(resource) ?? 0) + perCycle * cyclesStarted);
    }
  }
  const wasFedFor = earlier?.fedSecondsRemaining ?? null;
  const isFedFor = later?.fedSecondsRemaining ?? null;
  // Fed time only ever counts down, except when a unit is eaten (one per tick at most).
  if (wasFedFor !== null && isFedFor !== null && isFedFor > wasFedFor + negligibleAmount) {
    record('eaten', 'food', 1, asSource, null);
    changes.set('food', (changes.get('food') ?? 0) + 1);
  }
}

type PairFound = (source: MovementEnd, destination: MovementEnd, amount: number) => void;

/** Pairs sources with destinations where it is unambiguous, reducing each change's `remaining`. */
function pairChanges(sources: Change[], destinations: Change[], onPair: PairFound): void {
  const move = (source: Change, destination: Change) => {
    const amount = Math.min(source.remaining, destination.remaining);
    source.remaining -= amount;
    destination.remaining -= amount;
    onPair(source.end, destination.end, amount);
  };
  for (const source of sources) {
    const equal = destinations.filter((destination) => isLeft(destination) && sameAmount(destination, source));
    const equalSources = sources.filter((other) => isLeft(other) && sameAmount(other, source));
    const [only] = equal;
    if (equal.length === 1 && equalSources.length === 1 && only !== undefined) {
      move(source, only);
    }
  }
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

function kindOfPairedMove(source: MovementEnd, destination: MovementEnd): MovementKind {
  const isVehicle = (end: MovementEnd) => end.role === 'train' || end.role === 'ship';
  if (isVehicle(source) && !isVehicle(destination)) {
    return 'unloaded';
  }
  if (isVehicle(destination) && !isVehicle(source)) {
    return 'loaded';
  }
  if (source.role === 'producer' && (destination.role === 'storehouse' || destination.role === 'station')) {
    return 'collected';
  }
  if (destination.role === 'producer' || destination.role === 'cottage') {
    return 'supplied';
  }
  return destination.role === 'constructionSite' ? 'deliveredToSite' : 'transferred';
}

function unpairedDecreaseKind(cause: MovementCause, newSite: HolderSnapshot | null, source: MovementEnd): MovementKind {
  if (cause === 'debugTool') {
    return 'removedByDebug';
  }
  return newSite !== null && source.key !== newSite.key ? 'paidForConstruction' : 'lost';
}

function unpairedIncreaseKind(cause: MovementCause, removedBuilding: HolderSnapshot | null): MovementKind {
  if (cause === 'debugTool') {
    return 'addedByDebug';
  }
  return removedBuilding !== null ? 'refunded' : 'appeared';
}

function isLeft(change: Change): boolean {
  return change.remaining > negligibleAmount;
}

function sameAmount(first: Change, second: Change): boolean {
  return Math.abs(first.remaining - second.remaining) <= negligibleAmount;
}

function onlyItem<Item>(items: readonly Item[]): Item | null {
  return items.length === 1 ? (items[0] ?? null) : null;
}

/** Just the identifying part of a holder snapshot, so log entries do not keep whole snapshots alive. */
function endOf(holder: HolderSnapshot | null | undefined): MovementEnd {
  return {
    key: holder?.key ?? 'unknown',
    role: holder?.role ?? 'otherBuilding',
    label: holder?.label ?? 'unknown',
    islandId: holder?.islandId ?? null,
    buildingId: holder?.buildingId ?? null,
  };
}

function withIsland(end: MovementEnd, islandId: MovementEnd['islandId']): MovementEnd {
  return end.islandId === islandId ? end : { ...end, islandId };
}
