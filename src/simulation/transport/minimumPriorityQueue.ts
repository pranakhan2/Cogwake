// A binary heap that hands back the entry with the smallest priority first.
// Entries of equal priority come out in the order they were added, so path
// searches that use it are deterministic.

interface QueueEntry<Item> {
  readonly item: Item;
  readonly priority: number;
  readonly additionOrder: number;
}

export class MinimumPriorityQueue<Item> {
  private readonly heap: QueueEntry<Item>[] = [];
  private additionsSoFar = 0;

  add(item: Item, priority: number): void {
    this.heap.push({ item, priority, additionOrder: this.additionsSoFar });
    this.additionsSoFar += 1;
    this.siftUp(this.heap.length - 1);
  }

  /** Removes and returns the item with the smallest priority, or undefined when empty. */
  takeSmallest(): Item | undefined {
    const smallest = this.heap[0];
    const last = this.heap.pop();
    if (smallest === undefined || last === undefined) {
      return undefined;
    }
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return smallest.item;
  }

  private siftUp(startIndex: number): void {
    let index = startIndex;
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (!this.comesBefore(index, parentIndex)) {
        return;
      }
      this.swap(index, parentIndex);
      index = parentIndex;
    }
  }

  private siftDown(startIndex: number): void {
    let index = startIndex;
    for (;;) {
      const leftChild = index * 2 + 1;
      const rightChild = leftChild + 1;
      let first = index;
      if (leftChild < this.heap.length && this.comesBefore(leftChild, first)) {
        first = leftChild;
      }
      if (rightChild < this.heap.length && this.comesBefore(rightChild, first)) {
        first = rightChild;
      }
      if (first === index) {
        return;
      }
      this.swap(index, first);
      index = first;
    }
  }

  private comesBefore(firstIndex: number, secondIndex: number): boolean {
    const first = this.heap[firstIndex];
    const second = this.heap[secondIndex];
    if (first === undefined || second === undefined) {
      return false;
    }
    if (first.priority !== second.priority) {
      return first.priority < second.priority;
    }
    return first.additionOrder < second.additionOrder;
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
