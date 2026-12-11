// Keeps a container's children in step with a list of items, by key: rows
// for new keys are created, rows for vanished keys removed, and the rest
// updated in place. Used wherever the interface shows a list that changes
// while the player watches (storage rows, train stops, cargo).

export interface KeyedRow<Item> {
  readonly element: HTMLElement;
  update(item: Item): void;
}

export class KeyedList<Item> {
  private readonly rowsByKey = new Map<string, KeyedRow<Item>>();
  private currentKeyOrder = '';

  constructor(
    readonly container: HTMLElement,
    private readonly keyOf: (item: Item) => string,
    private readonly createRow: (item: Item) => KeyedRow<Item>,
  ) {}

  update(items: readonly Item[]): void {
    const keys = items.map(this.keyOf);
    this.removeRowsNotIn(new Set(keys));
    for (const item of items) {
      this.rowFor(item).update(item);
    }
    const keyOrder = keys.join('\n');
    if (keyOrder !== this.currentKeyOrder) {
      this.currentKeyOrder = keyOrder;
      this.container.replaceChildren(...keys.map((key) => this.rowsByKey.get(key)?.element ?? ''));
    }
  }

  private rowFor(item: Item): KeyedRow<Item> {
    const key = this.keyOf(item);
    let row = this.rowsByKey.get(key);
    if (row === undefined) {
      row = this.createRow(item);
      this.rowsByKey.set(key, row);
    }
    return row;
  }

  private removeRowsNotIn(keptKeys: ReadonlySet<string>): void {
    for (const key of [...this.rowsByKey.keys()]) {
      if (!keptKeys.has(key)) {
        this.rowsByKey.delete(key);
      }
    }
  }
}
