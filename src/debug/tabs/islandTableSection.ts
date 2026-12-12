// A section that is one table with the island choice above it: the shape of
// most debug sections. The caller says how to make the rows for an island
// choice ("all" or an island id) and how to show them.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import type { DebugContext } from '../DebugContext';
import { DebugTable, type DebugColumn, type DebugTableOptions } from '../window/DebugTable';
import { element, toolbar } from '../window/dom';
import type { DebugSection } from './DebugSection';
import { IslandFilter } from './islandFilter';

export interface IslandTableDefinition<Row> {
  readonly title: string;
  readonly columns: readonly DebugColumn<Row>[];
  readonly options: DebugTableOptions<Row>;
  readonly rowsFor: (state: GameState, data: GameData, islandFilter: string) => Row[];
}

export function islandTableSection<Row>(context: DebugContext, definition: IslandTableDefinition<Row>): DebugSection {
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(definition.rowsFor(state, gameData, islandFilter.value));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const table = new DebugTable<Row>(definition.columns, definition.options);
  return {
    title: definition.title,
    element: element('div', '', toolbar(islandFilter.element), table.element),
    refresh,
  };
}
