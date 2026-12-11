// A priority queue that always hands out the entry with the smallest
// distance, used to search outwards from a tile nearest-first. Entries with
// equal distance come out in the order they went in, so searches stay
// deterministic.

interface QueuedEntry<Item> {
  readonly item: Item;
  readonly distance: number;
  /** Breaks ties between equal distances in favour of the earlier entry. */
  readonly arrivalOrder: number;
}

export class NearestFirstQueue<Item> {
  /** A binary heap: each entry comes out no later than its two children. */
  private readonly heap: QueuedEntry<Item>[] = [];
  private entriesAdded = 0;

  get isEmpty(): boolean {
    return this.heap.length === 0;
  }

  add(item: Item, distance: number): void {
    this.heap.push({ item, distance, arrivalOrder: this.entriesAdded });
    this.entriesAdded += 1;
    this.moveUp(this.heap.length - 1);
  }

  /** Removes and returns the nearest entry, or null when the queue is empty. */
  takeNearest(): { readonly item: Item; readonly distance: number } | null {
    const nearest = this.heap[0];
    const last = this.heap.pop();
    if (nearest === undefined || last === undefined) {
      return null;
    }
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.moveDown(0);
    }
    return { item: nearest.item, distance: nearest.distance };
  }

  private comesBefore(firstIndex: number, secondIndex: number): boolean {
    const first = this.heap[firstIndex];
    const second = this.heap[secondIndex];
    if (first === undefined || second === undefined) {
      return false;
    }
    if (first.distance !== second.distance) {
      return first.distance < second.distance;
    }
    return first.arrivalOrder < second.arrivalOrder;
  }

  private moveUp(index: number): void {
    let childIndex = index;
    while (childIndex > 0) {
      const parentIndex = Math.floor((childIndex - 1) / 2);
      if (!this.comesBefore(childIndex, parentIndex)) {
        return;
      }
      this.swap(childIndex, parentIndex);
      childIndex = parentIndex;
    }
  }

  private moveDown(index: number): void {
    let parentIndex = index;
    for (;;) {
      const leftIndex = parentIndex * 2 + 1;
      const rightIndex = leftIndex + 1;
      let earliestIndex = parentIndex;
      if (this.comesBefore(leftIndex, earliestIndex)) {
        earliestIndex = leftIndex;
      }
      if (this.comesBefore(rightIndex, earliestIndex)) {
        earliestIndex = rightIndex;
      }
      if (earliestIndex === parentIndex) {
        return;
      }
      this.swap(parentIndex, earliestIndex);
      parentIndex = earliestIndex;
    }
  }

  private swap(firstIndex: number, secondIndex: number): void {
    const first = this.heap[firstIndex];
    const second = this.heap[secondIndex];
    if (first !== undefined && second !== undefined) {
      this.heap[firstIndex] = second;
      this.heap[secondIndex] = first;
    }
  }
}
