// The population tab: each island's settlement, as the settlement system
// judges it — spare beds, work waiting for hands, the time between settlers,
// progress towards the next one, and what holds settlers back.

import type { Island } from '../../../simulation';
import type { DebugContext } from '../../DebugContext';
import { secondsBetweenSettlersOn, spareBedsOn, whatHoldsSettlersBack, workWaitingForHands } from '../../state/simulationQueries';
import { islandsOf, workersOf } from '../../state/stateAccess';
import { DebugTable } from '../../window/DebugTable';
import type { DebugSection } from '../DebugSection';

const holdUpExplanations: Record<string, string> = {
  noSpareBeds: 'no spare beds in finished cottages',
  noWorkWaiting: 'no work waiting (jobless already cover the free posts)',
  noFoodInReach: 'no food within walking range of a spare bed',
};

export function settlementSection(context: DebugContext): DebugSection {
  const table = new DebugTable<Island>(
    [
      { heading: 'Island', text: (island) => island.name },
      { heading: 'Workers (jobless)', text: (island) => workerCounts(context, island) },
      { heading: 'Spare beds', text: (island) => String(spareBedsOn(context.session.state, context.session.gameData, island.id)) },
      { heading: 'Work waiting', text: (island) => String(workWaitingForHands(context.session.state, context.session.gameData, island.id)) },
      { heading: 'Next settler', text: (island) => nextSettlerText(context, island) },
      { heading: 'Held back by', text: (island) => holdUpText(context, island), wraps: true },
    ],
    {
      keyOf: (island) => island.id,
      toneOf: (island) => (whatHoldsSettlersBack(context.session.state, context.session.gameData, island.id) === null ? '' : 'is-warning'),
    },
  );
  return {
    title: 'Settlement per island',
    element: table.element,
    refresh: () => table.update(islandsOf(context.session.state)),
  };
}

function workerCounts(context: DebugContext, island: Island): string {
  const islanders = workersOf(context.session.state).filter((worker) => worker.islandId === island.id);
  return `${islanders.length} (${islanders.filter((worker) => worker.workplaceId === null).length})`;
}

function nextSettlerText(context: DebugContext, island: Island): string {
  const progress = island.settlerArrivalProgress ?? 0;
  const interval = secondsBetweenSettlersOn(context.session.state, context.session.gameData, island.id);
  return `${(progress * 100).toFixed(0)}% of ${interval.toFixed(0)}s`;
}

function holdUpText(context: DebugContext, island: Island): string {
  const holdUp = whatHoldsSettlersBack(context.session.state, context.session.gameData, island.id);
  return holdUp === null ? 'nothing: settlers are coming' : (holdUpExplanations[holdUp] ?? holdUp);
}
