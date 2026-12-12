// Likely problems in how goods move, in plain words, for the top of the
// logistics tab: the things a tester would otherwise find only by reading
// every table. Each finder looks at one part of the transport (stations and
// trains, carts, works, ships) and none of them changes the world.

import type { GameData } from '../../../../game-data';
import type { GameState, IslandId, TileCoordinate } from '../../../../simulation';
import { cartViewOf, worksSiteTile } from '../../../state/simulationQueries';
import { buildingWithId, seaRoutesOf, shortId } from '../../../state/stateAccess';
import { worksLabel, worksOf } from '../../../state/transportAccess';
import { cartProblems } from './cartProblems';
import { stationProblems, trainProblems } from './railwayProblems';

export type LogisticsProblemKind =
  | 'stationUnreachable'
  | 'stationWithoutTrains'
  | 'platformFull'
  | 'producerUnreachable'
  | 'outputWithNowhereToGo'
  | 'cartsIdleWhileGoodsWait'
  | 'trainWithNowhereToUnload'
  | 'trainCallsNowhere'
  | 'railwayFault'
  | 'worksWithoutBuilders'
  | 'shippedBothWays';

export interface LogisticsProblem {
  readonly kind: LogisticsProblemKind;
  /** Null for a sea route, which joins two islands. */
  readonly islandId: IslandId | null;
  /** What the problem is about, as the debug window names it: "station #9", "train #3". */
  readonly subject: string;
  readonly problem: string;
  /** Where to look on the map, if anywhere. */
  readonly tile: TileCoordinate | null;
}

export function findLogisticsProblems(state: GameState, data: GameData): LogisticsProblem[] {
  const view = cartViewOf(state, data);
  return [
    ...stationProblems(state, data, view),
    ...trainProblems(state, data),
    ...cartProblems(state, data, view),
    ...worksProblems(state),
    ...seaRouteProblems(state),
  ];
}

/** Works nobody has joined go up only at the company crew's pace, and works with nowhere to stand not at all. */
function worksProblems(state: GameState): LogisticsProblem[] {
  return worksOf(state)
    .filter((works) => works.remainingSteps.length > 0 && works.builderWorkerIds.length === 0)
    .map((works) => {
      const siteTile = worksSiteTile(state, works);
      return {
        kind: 'worksWithoutBuilders' as const,
        islandId: works.islandId,
        subject: worksLabel(works),
        problem:
          siteTile === null
            ? 'no builder can stand anywhere on the step under way'
            : 'no builder has joined, so only the company crew is building it (slowly); is anyone jobless and within reach?',
        tile: siteTile,
      };
    });
}

/** A good on both manifests is carried there and back again for nothing. */
function seaRouteProblems(state: GameState): LogisticsProblem[] {
  return seaRoutesOf(state).flatMap((route) => {
    const both = route.manifests.outbound.filter((resource) => route.manifests.return.includes(resource));
    return both.length === 0
      ? []
      : [
          {
            kind: 'shippedBothWays' as const,
            islandId: null,
            subject: `sea route ${shortId(route.id)}`,
            problem: `${both.join(', ')} switched on in both directions, so goods may sail round in a loop`,
            tile: buildingWithId(state, route.originHarbourId)?.tile ?? null,
          },
        ];
  });
}
