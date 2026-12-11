// A list of goods with icon, name, amount and a bar showing how full the
// building's store of each one is. Used for building storage and cargo holds.

import type { GameData, ResourceKind } from '../../game-data';
import { resourceIconUrl } from '../art';
import { element, iconImage, setFraction, setTextIfChanged, setVisible } from '../dom/elements';
import { KeyedList } from '../dom/KeyedList';

export interface StorageRow {
  readonly resource: ResourceKind;
  readonly amount: number;
  /** Null hides the bar, for cargo where only the total hold has a limit. */
  readonly capacity: number | null;
  /** Extra words after the amount, such as a cargo's destination. */
  readonly note?: string;
}

export class StorageRows {
  readonly element = element('div', 'storage-rows');
  private readonly emptyNote: HTMLElement;
  private readonly rows: KeyedList<StorageRow>;

  constructor(
    private readonly data: GameData,
    emptyText: string,
  ) {
    const list = element('div', 'storage-rows__list');
    this.emptyNote = element('p', 'storage-rows__empty', emptyText);
    this.rows = new KeyedList(list, (row) => row.resource + (row.note ?? ''), (row) => this.createRow(row.resource));
    this.element.append(list, this.emptyNote);
  }

  update(rows: readonly StorageRow[]): void {
    this.rows.update(rows);
    setVisible(this.emptyNote, rows.length === 0);
  }

  private createRow(resource: ResourceKind) {
    const amountLabel = element('span', 'storage-row__amount');
    const note = element('span', 'storage-row__note');
    const bar = element('span', 'progress-bar progress-bar--thin', element('span', 'progress-bar__fill'));
    const row = element(
      'div',
      'storage-row',
      iconImage(resourceIconUrl(resource), 'storage-row__icon'),
      element('span', 'storage-row__name', this.data.resources[resource].displayName, note),
      amountLabel,
      bar,
    );
    return {
      element: row,
      update: (stored: StorageRow) => {
        const amount = Math.floor(stored.amount);
        setTextIfChanged(amountLabel, stored.capacity === null ? String(amount) : `${amount} / ${stored.capacity}`);
        setTextIfChanged(note, stored.note ?? '');
        setVisible(bar, stored.capacity !== null);
        setFraction(bar, stored.capacity === null ? 0 : stored.amount / stored.capacity);
        row.classList.toggle('is-full', stored.capacity !== null && stored.amount >= stored.capacity);
      },
    };
  }
}
