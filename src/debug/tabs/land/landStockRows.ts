// One row per producer that works the land, for the debug window and the
// diagnostic report: the ground in its reach, how full it is, how fast it is
// taken and grows back, where it would settle, and the pace the land allows.

import type { GameData } from '../../../game-data';
import type { GameState } from '../../../simulation';
import { stockOutlookOf, workedTilesOf } from '../../state/simulationQueries';
import { buildingLabel, buildingsOf, islandNameOf, shortId } from '../../state/stateAccess';

export interface LandStockRow {
  readonly buildingId: string;
  readonly building: string;
  readonly island: string;
  readonly ground: string;
  readonly stock: string;
  readonly flow: string;
  readonly outlook: string;
  readonly isThin: boolean;
}

export function landStockRows(state: GameState, data: GameData, islandFilter: string): LandStockRow[] {
  const rows: LandStockRow[] = [];
  for (const building of buildingsOf(state)) {
    const outlook = state.naturalResources === undefined ? null : stockOutlookOf(state, data, building);
    if (outlook === null || (islandFilter !== 'all' && building.islandId !== islandFilter)) {
      continue;
    }
    const percent = outlook.fullStock > 0 ? Math.round((100 * outlook.stock) / outlook.fullStock) : 0;
    const settles = outlook.settlesAtShare === null ? 'outruns regrowth' : `settles ${Math.round(outlook.settlesAtShare * 100)}%`;
    const sharing = outlook.sharingProducerIds.map(shortId).join(' ');
    rows.push({
      buildingId: building.id,
      building: buildingLabel(building),
      island: islandNameOf(state, building.islandId),
      ground: `${outlook.ground.terrain} × ${workedTilesOf(state, outlook.ground, building).length} tiles`,
      stock: `${outlook.stock.toFixed(1)} / ${outlook.fullStock} (${percent}%)`,
      flow: `${outlook.stockChangePerMinute >= 0 ? '+' : ''}${outlook.stockChangePerMinute.toFixed(1)}/min (taken ${outlook.harvestPerMinute.toFixed(1)}, regrows ${outlook.regrowthPerMinute.toFixed(1)}, most ${outlook.mostRegrowthPerMinute.toFixed(1)})`,
      outlook: `pace ${outlook.pace.toFixed(2)}; ${settles}${sharing === '' ? '' : `; shared with ${sharing}`}`,
      isThin: outlook.pace < 1 || outlook.settlesAtShare === null,
    });
  }
  return rows;
}

/** The rows as text lines, for the diagnostic report. */
export function landStockLines(state: GameState, data: GameData): string[] {
  return landStockRows(state, data, 'all').map((row) => `${row.building} (${row.island}): ${row.ground}; ${row.stock}; ${row.flow}; ${row.outlook}`);
}
