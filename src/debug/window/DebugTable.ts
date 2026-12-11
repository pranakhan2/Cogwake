// A table of live rows that updates in place: rows are kept by key, and a
// cell's text is only written when it changed, so refreshing a table that
// shows the same thing touches nothing. Long lists are capped to keep the
// DOM small; a note says how many rows were left out.

import { element, setTextIfChanged } from './dom';

export interface DebugColumn<Row> {
  readonly heading: string;
  readonly text: (row: Row) => string;
  /** Wider columns wrap; others stay on one line. */
  readonly wraps?: boolean;
  /** In the narrow one-line layout, put the heading before the value (for bare numbers). */
  readonly headedInLine?: boolean;
}

export interface DebugTableOptions<Row> {
  readonly keyOf: (row: Row) => string;
  /** Makes rows pressable: a tap shows that entity in the game. */
  readonly onRowPress?: (row: Row) => void;
  /** Marks a row as a problem (red) or worth a look (amber). */
  readonly toneOf?: (row: Row) => '' | 'is-warning' | 'is-problem';
  readonly maximumRows?: number;
  readonly emptyText?: string;
  /**
   * How rows are laid out when the window is narrow: as cards of
   * "heading value" lines (the default), or each row as one flowing line,
   * for logs and tables of short values.
   */
  readonly narrowLayout?: 'cards' | 'lines';
}

interface TableRow<Row> {
  readonly element: HTMLTableRowElement;
  readonly cells: HTMLTableCellElement[];
  current: Row;
}

const defaultMaximumRows = 150;

export class DebugTable<Row> {
  readonly element: HTMLElement;
  private readonly body = element('tbody');
  private readonly note = element('p', 'debug-table__note');
  private readonly rowsByKey = new Map<string, TableRow<Row>>();
  private keyOrder = '';

  constructor(
    private readonly columns: readonly DebugColumn<Row>[],
    private readonly options: DebugTableOptions<Row>,
  ) {
    const headings = element('tr', '', ...columns.map((column) => element('th', '', column.heading)));
    const table = element('table', options.narrowLayout === 'lines' ? 'debug-table is-lines' : 'debug-table', element('thead', '', headings), this.body);
    this.element = element('div', 'debug-table__frame', element('div', 'debug-table__scroller', table), this.note);
  }

  update(rows: readonly Row[]): void {
    const maximum = this.options.maximumRows ?? defaultMaximumRows;
    const shown = rows.slice(0, maximum);
    const keys = shown.map(this.options.keyOf);
    const kept = new Set(keys);
    for (const key of [...this.rowsByKey.keys()]) {
      if (!kept.has(key)) {
        this.rowsByKey.delete(key);
      }
    }
    shown.forEach((row, index) => this.updateRow(keys[index] ?? '', row));
    const keyOrder = keys.join('\n');
    if (keyOrder !== this.keyOrder) {
      this.keyOrder = keyOrder;
      this.body.replaceChildren(...keys.map((key) => this.rowsByKey.get(key)?.element ?? ''));
    }
    const noteText =
      rows.length === 0 ? (this.options.emptyText ?? 'None.') : rows.length > maximum ? `Showing ${maximum} of ${rows.length}; narrow the filter to see the rest.` : '';
    setTextIfChanged(this.note, noteText);
    this.note.hidden = noteText === '';
  }

  private updateRow(key: string, row: Row): void {
    let tableRow = this.rowsByKey.get(key);
    if (tableRow === undefined) {
      tableRow = this.createRow(row);
      this.rowsByKey.set(key, tableRow);
    }
    tableRow.current = row;
    this.columns.forEach((column, index) => {
      const cell = tableRow.cells[index];
      if (cell !== undefined) {
        setTextIfChanged(cell, column.text(row));
      }
    });
    const tone = this.options.toneOf?.(row) ?? '';
    const className = `${this.options.onRowPress === undefined ? '' : 'is-pressable'} ${tone}`.trim();
    if (tableRow.element.className !== className) {
      tableRow.element.className = className;
    }
  }

  private createRow(row: Row): TableRow<Row> {
    const cells = this.columns.map((column) => {
      const cell = element('td', column.wraps === true ? 'wraps' : '');
      // Shown before the value when a narrow window lays rows out as cards.
      cell.dataset.heading = column.heading;
      if (column.headedInLine === true) {
        cell.dataset.headedInLine = '';
      }
      return cell;
    });
    const tableRow: TableRow<Row> = { element: element('tr', '', ...cells), cells, current: row };
    const onRowPress = this.options.onRowPress;
    if (onRowPress !== undefined) {
      tableRow.element.addEventListener('click', () => onRowPress(tableRow.current));
    }
    return tableRow;
  }
}
