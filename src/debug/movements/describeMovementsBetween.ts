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
//    increases (destinations), known partners first (a cart and the places
//    its job names, a train and its station; see movementPairing). When
//    several sources and several destinations remain, which went where
//    cannot be told; each is logged as "moved" with the other end unknown.
// 3. Unpaired leftovers: a decrease while a new construction site, works or
//    train appeared was its payment (named when only one appeared); an
//    increase while a building, station or works disappeared was its refund;
//    otherwise goods were lost or appeared (or a debug tool did it).
//
// Carts never hand goods to one another: a cart that put goods down at a hub
// in the same tick another took the same amount away there shows as one
// cart's loss and the other's gain, and is logged as both steps via the hub.
//
// Limits: only net changes are seen. Goods that enter and leave the same
// holder within one comparison cancel out and are invisible, and a
// comparison over several ticks merges their movements.

import { resourceDefinitions, resourceKinds, type ResourceKind } from '../../game-data';
import type { HolderRole, HolderSnapshot, HoldingsSnapshot, MovementEnd } from './holdingsSnapshot';
import { kindOfPairedMove, unpairedDecreaseKind, unpairedIncreaseKind } from './movementKinds';
import { isLeft, negligibleAmount, pairChanges, type Change } from './movementPairing';
import type { Movement, MovementCause, MovementKind } from './movementTypes';

/** Holders that come and go in normal running (a train's holder for a destination empties, say), so never explain a refund. */
const holdersThatComeAndGo: readonly HolderRole[] = ['train', 'cart', 'ship'];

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
    const partnerKeys = new Set([...(earlier?.partnerKeys ?? []), ...(later?.partnerKeys ?? [])]);
    explainProductionAndEating(earlier, later, changes, asSource, asDestination, record);
    for (const [resource, change] of changes) {
      if (Math.abs(change) <= negligibleAmount) {
        continue;
      }
      const group = `${resource}|${islandId ?? 'sea'}`;
      const target = change < 0 ? decreases : increases;
      const list = target.get(group) ?? [];
      list.push({ end: change < 0 ? asSource : asDestination, partnerKeys, remaining: Math.abs(change) });
      target.set(group, list);
    }
  }

  const newPurchases = [...after.holders.values()].filter((holder) => holder.purchase !== null && holder.purchase !== before.holders.get(holder.key)?.purchase);
  const paidTo = onlyItem(newPurchases);
  const removedHolder = onlyItem([...before.holders.values()].filter((holder) => !holdersThatComeAndGo.includes(holder.role) && !after.holders.has(holder.key)));
  for (const group of new Set([...decreases.keys(), ...increases.keys()])) {
    const resource = group.split('|')[0] as ResourceKind;
    const sources = decreases.get(group) ?? [];
    const destinations = increases.get(group) ?? [];
    pairChanges(sources, destinations, (source, destination, amount) => {
      const hub = hubBetweenCarts(source, destination, before, after);
      const steps: Array<readonly [MovementEnd, MovementEnd]> = hub === null ? [[source.end, destination.end]] : [[source.end, hub], [hub, destination.end]];
      for (const [from, to] of steps) {
        record(kindOfPairedMove(from, to), resource, amount, from, to);
      }
    });
    const bothSidesLeft = sources.some(isLeft) && destinations.some(isLeft);
    for (const source of sources.filter(isLeft)) {
      const kind = bothSidesLeft ? 'moved' : unpairedDecreaseKind(cause, newPurchases, source.end);
      record(kind, resource, source.remaining, source.end, kind === 'paidForConstruction' && paidTo !== null ? endOf(paidTo) : null);
    }
    for (const destination of destinations.filter(isLeft)) {
      const kind = bothSidesLeft ? 'moved' : unpairedIncreaseKind(cause, removedHolder);
      record(kind, resource, destination.remaining, kind === 'refunded' ? endOf(removedHolder) : null, destination.end);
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
    const eaten = foodEaten(earlier, changes);
    record('eaten', eaten, 1, asSource, null);
    changes.set(eaten, (changes.get(eaten) ?? 0) + 1);
  }
}

/** The food a cottage ate: the kind its pantry fell by, or, if refilled at once, the kind it held most of. */
function foodEaten(pantryBefore: HolderSnapshot | undefined, changes: ReadonlyMap<ResourceKind, number>): ResourceKind {
  const foods = resourceKinds.filter((kind) => resourceDefinitions[kind].isEaten);
  const fallen = foods.find((kind) => (changes.get(kind) ?? 0) < 0);
  const held = (kind: ResourceKind) => pantryBefore?.amounts[kind] ?? 0;
  return fallen ?? foods.reduce((most, kind) => (held(kind) > held(most) ? kind : most));
}

/** The hub two carts both work from or to, when goods seem to pass from one cart to the other; null otherwise. */
function hubBetweenCarts(source: Change, destination: Change, before: HoldingsSnapshot, after: HoldingsSnapshot): MovementEnd | null {
  if (source.end.role !== 'cart' || destination.end.role !== 'cart') {
    return null;
  }
  const sharedKey = [...source.partnerKeys].find((key) => destination.partnerKeys.has(key));
  const hub = sharedKey === undefined ? undefined : (after.holders.get(sharedKey) ?? before.holders.get(sharedKey));
  return hub === undefined ? null : withIsland(endOf(hub), source.end.islandId);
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
    tile: holder?.tile ?? null,
  };
}

function withIsland(end: MovementEnd, islandId: MovementEnd['islandId']): MovementEnd {
  return end.islandId === islandId ? end : { ...end, islandId };
}
