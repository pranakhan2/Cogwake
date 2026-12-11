// Every tab of the debug window and the sections it is made of, in order.
// To show a new system (the hand-drawn railway, roads and carts), write a
// section factory beside the others and add it to the right tab here.

import { buildingsSection } from './buildings/buildingSections';
import type { DebugTabDefinition } from './DebugSection';
import { seaRoutesSection, stationsSection, storehousesSection, trainLinesSection } from './logistics/logisticsSections';
import { lastMinuteTotalsSection, movementLogSection } from './movements/movementSections';
import { displaySection, entityCountsSection, framesSection } from './performance/performanceSections';
import { workersSection, workplacesSection } from './population/populationSections';
import { settlementSection } from './population/settlementSection';
import { cheatsSection } from './tools/cheatsSection';
import { overlaysSection } from './tools/overlaysSection';
import { saveAndReportSection } from './tools/saveAndReportSection';
import { clockSection, worldStateSection } from './tools/stateSections';

export const debugTabCatalogue: readonly DebugTabDefinition[] = [
  { id: 'performance', title: 'Performance', shortTitle: 'Perf', refreshIntervalMilliseconds: 250, sections: [framesSection, displaySection, entityCountsSection] },
  { id: 'population', title: 'Population and jobs', shortTitle: 'Jobs', refreshIntervalMilliseconds: 500, sections: [settlementSection, workersSection, workplacesSection] },
  { id: 'buildings', title: 'Buildings', shortTitle: 'Bldgs', refreshIntervalMilliseconds: 500, sections: [buildingsSection] },
  { id: 'logistics', title: 'Logistics', shortTitle: 'Logist.', refreshIntervalMilliseconds: 500, sections: [trainLinesSection, seaRoutesSection, stationsSection, storehousesSection] },
  { id: 'movements', title: 'Resource movements', shortTitle: 'Moves', refreshIntervalMilliseconds: 500, sections: [lastMinuteTotalsSection, movementLogSection] },
  { id: 'tools', title: 'State and tools', shortTitle: 'Tools', refreshIntervalMilliseconds: 500, sections: [worldStateSection, clockSection, overlaysSection, saveAndReportSection, cheatsSection] },
];
