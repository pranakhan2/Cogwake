// Every tab of the debug window and the sections it is made of, in order.
// To show a new system, write a section factory beside the others and add
// it to the right tab here.

import { buildingsSection } from './buildings/buildingSections';
import type { DebugTabDefinition } from './DebugSection';
import { landStockSection } from './land/landStockSection';
import { cartHubsSection, cartsSection } from './logistics/cartSections';
import { logisticsProblemsSection, seaRoutesSection, storehousesSection, worksSection } from './logistics/logisticsSections';
import { islandTransportSection, stationsSection, trainsSection } from './logistics/railwaySections';
import { lastMinuteTotalsSection, movementLogSection } from './movements/movementSections';
import { displaySection, entityCountsSection, framesSection } from './performance/performanceSections';
import { workersSection, workplacesSection } from './population/populationSections';
import { settlementSection } from './population/settlementSection';
import { cheatsSection } from './tools/cheatsSection';
import { overlaysSection } from './tools/overlaysSection';
import { saveAndReportSection } from './tools/saveAndReportSection';
import { soundSection } from './tools/soundSection';
import { clockSection, worldStateSection } from './tools/stateSections';

export const debugTabCatalogue: readonly DebugTabDefinition[] = [
  { id: 'performance', title: 'Performance', shortTitle: 'Perf', refreshIntervalMilliseconds: 250, sections: [framesSection, displaySection, entityCountsSection] },
  { id: 'population', title: 'Population', shortTitle: 'Jobs', refreshIntervalMilliseconds: 500, sections: [settlementSection, workersSection, workplacesSection] },
  { id: 'buildings', title: 'Buildings', shortTitle: 'Bldgs', refreshIntervalMilliseconds: 500, sections: [buildingsSection, landStockSection] },
  {
    id: 'logistics',
    title: 'Logistics',
    shortTitle: 'Logist.',
    refreshIntervalMilliseconds: 500,
    sections: [
      logisticsProblemsSection,
      islandTransportSection,
      stationsSection,
      trainsSection,
      cartHubsSection,
      cartsSection,
      worksSection,
      seaRoutesSection,
      storehousesSection,
    ],
  },
  { id: 'movements', title: 'Movements', shortTitle: 'Moves', refreshIntervalMilliseconds: 500, sections: [lastMinuteTotalsSection, movementLogSection] },
  { id: 'tools', title: 'State & tools', shortTitle: 'Tools', refreshIntervalMilliseconds: 500, sections: [worldStateSection, clockSection, overlaysSection, soundSection, saveAndReportSection, cheatsSection] },
];
