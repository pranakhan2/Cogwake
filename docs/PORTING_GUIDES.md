# Cogwake — Porting guides

The simulation moved to hand-drawn railways, roads and carts (save format 4,
docs/GAME_DESIGN.md section 8). The interface, its guidance and the debug
window still read the old model and do not compile. These guides say what
went, what replaces it, and which tests come back when each part is ported.
Everything named here is exported from `src/simulation` (or `src/game-data`)
unless a path is given.

## What changed for every reader

| Old | New |
|---|---|
| `state.trackSegments`, `state.trainLines`, `TrackSegment`, `TrainLine`, `TrainLineId` | `state.railways[islandId]` (`Railway`: `mainLine`, `branches`, `stations`, `trains`, `tally`). `trackPiecesOf(railway)` for drawing, `describeLayout`, `allTrackTiles`. |
| Station **building** (`BuildingKind 'station'`, `buildings.station`) | `RailwayStation` inside `railway.stations` (id, tile, `storage` on its platform). Not a building: `BuildingKind` has no `'station'`. `findStation(state, id)`. |
| `catchmentRadiusTiles`, `buildingsServing`, `consumersServedBy`, `storehousesServedBy` | Carts. `cartServiceOf(state, data, placeId)` says which hub serves a building and the trip time; `placesServedByHub(state, data, hubId)` lists what a depot, harbour or station serves; `cartPlacesOf` lists the places; `cartPlacements(state.carts, ...)` for drawing carts. |
| `isStationWithTrainService`, `trainLinesStoppingAt` | `stationHasTrainService`, `trainCallsAt(train, stationId)`, `isStationOnBranch`, `passengerTrainsBetween`, `goodsTrainsBetween`. |
| `stopDistancesAlongRoute`, line timings | `lapSeconds`, `sectionTimes`, `stationsAhead`, `timingForTrain`; the railway panel: `trackSummary`, `slowestClimb`, `trainTimeShares`, `railwayThroughput`. |
| `walkingDistanceTo`, `workers.walkingRangeTiles` | Walking is measured in time: `roads.walkingRangeSeconds`, `walkingReachFromTile(state, data, tile)`, `walkingSecondsTo`, `travelGridOf(state, data, islandId)` with `travelReachFrom` / `secondsTo`. A `TravelGrid` is not a `GameState`: build it with `travelGridOf`. |
| `Journey.destinationBuildingId`, walking `distanceAlongLegTiles`, ride `trainLineId` | Walking legs carry `secondsAlongLeg` over a `TimedPath` (`tiles` and `secondsAtTile`, not an array); a ride names `islandId`, `boardingStationId`, `alightingStationId`. |
| Commands `connectStations`, `removeTrainLine` | `layTrack`, `removeTrack`, `placeStation`, `removeStation`, `buyTrain`, `removeTrain`, `setTrainWagons`, `setTrainOverrides`, `setLoopDirection`, `layRoad`, `removeRoad`, `cancelWorks`. Previews before committing: `previewTrack`, `previewStation`, `previewRoad` (and `planTrack`, `planRoad`). Refusals: `cannotAfford`, `trackNotBuildable`, `stationNotPlaceable`, `roadNotBuildable`, `noRoadHere`, `notALoop`, and the rest in `commandTypes.ts`. |
| Refusal `stationServesTrainLine` | Gone: a station may be removed while trains run; they are sent on and its goods go to storage. |
| Milestones `firstTimber`, `aRoofAndAMeal`, `ironHorse` (loads), ... | `firstLine`, `ironHorse`, `roadInland`, `closeTheLoop`, `reachFarther`, `harbourBuilt`, `setSail`, `foothold`, `firstPour`, with new condition kinds (`stationsOnRailway`, `trainDeliveries`, `goodsBroughtInByRoad`, `deliveriesAroundLoop`, `branchOrBridgeTrack`, `finishedBuildingOnIsland`, `goodsLandedOnIsland`, ...). Measure with `measureMilestoneCondition`. |
| `vehicles.train` | `railway.trains` (locomotive) and `railway.wagons` (`goodsWagon`, `passengerCarriage`) in `src/game-data/railway.ts`. |
| `loadGameFromJson(json)` | `loadGameFromJson(json, data)`; a new problem `'tooOldToConvert'` needs words. |

New state the views can show: `state.heights` (a `HeightField`), `state.waterways`,
`state.roads`, `state.carts`, `state.works` (works under way:
`worksProgress`, `worksSiteTile`, `buildersOnWorks`).

## Interface (src/interface)

1. **Text** (`text/`): drop `station` from the building texts; give words to
   the nine new milestones (`goalText.ts`), the new refusals
   (`refusalMessages.ts`, drop `stationServesTrainLine`) and `tooOldToConvert`.
2. **Commands and feedback** (`commandFeedback.ts`, `GoalGuide.ts`): replace
   `connectStations` and `removeTrainLine` with the railway, road and works
   commands; make the switch exhaustive again.
3. **Queries** (`queries/`): replace `catchment.ts` with cart service (who
   serves this building, trip seconds, `suggestRoadFor` for "a road would
   help"); `foodSupply.ts` with `foodSourcesInReach` and walking seconds;
   `harbourSupply.ts` with `stationHasTrainService` and `hasStorehouseAccess`.
4. **Inspection** (`inspection/`): `TrainLineInspector` becomes a railway
   panel (trains, wagons, overrides, loop direction, lap time); the building
   inspector loses the station case and gains cart service and a works
   section; the worker inspector reads walking seconds.
5. **Development hooks and preview worlds** (`development/`): build preview
   worlds with `layTrack` / `placeStation` / `buyTrain` and the new
   milestone ids.
6. **Population figures** (`queries`, `inspection/residentsSection.ts`):
   `workWaitingForHands` now counts only jobless workers who can reach some
   work (`canReachSomeWork`).
7. `src/session/InteractionState.ts` and `src/session/autosave.ts` need the
   same two fixes (`TrainLineId`, `loadGameFromJson(json, data)`).

Tests that come back: `tests/interface/populationFigures.test.ts`,
`tests/interface/seaRouteManifest.test.ts`.

## Guidance (src/interface/guidance)

The goal card's advice must follow the new chain (docs/GAME_DESIGN.md section
9). The scripted player in `tests/playthrough` is a worked example of every
step: where to draw the first stretch and the loop (`railwayPlanning.ts`,
`findLoopNearSites`), when a road brings a producer in (`transportSteps.ts`,
`suggestRoad`), harbour and smelter sites (`seaSteps.ts`), and the hitches it
had to learn to avoid (a building that cuts carts off, `serviceGuard.ts`; a
full depot; a wagon taken by one good). Hitches to detect:

- a producer no cart reaches (offer a road via `suggestRoadFor`, a station,
  or a storehouse);
- a station no train calls at (`stationHasTrainService`);
- an open line whose convoy is slow (suggest closing the loop);
- a branch too short for the train, or with no station;
- works waiting for builders (`worksNeedBuilders`);
- stores full (`islandStorageTotals` against the storehouses' capacity).

Replace `catchmentRadiusTiles` and `walkingRangeTiles` in
`siteSuggestions.ts`, `homeGoalAdvice.ts` and `producerAdvice.ts` with cart
reach (`travelReachFrom` over `travelGridOf` within `roads.carts.rangeSeconds`)
and walking seconds.

Tests that come back: `tests/guidance/followingTheGoalCard.test.ts` (with
its helpers `tests/guidance/guidedPlayer.ts` and `wrongStarts.ts`, which
carry `// @ts-nocheck` until then).

## Debug window (src/debug)

- `state/stateAccess.ts`, `state/selectionTiles.ts`: read railways, stations
  and trains from `state.railways`; select track by `trackPiecesOf`.
- `state/simulationQueries.ts`: the modules `transport/stopService`,
  `transport/trainLoading` and `population/walkingPaths` are gone; use the
  cart queries, `stationsAhead` and `cargoOrdersAt`, and `walkingReachFrom`.
- `tabs/logistics/`: planned loading per train from `stationsAhead` and the
  loading rules in `trains/trainCargo.ts` (rounds of `loadingRoundUnits`);
  stop rows become station rows; add carts (`state.carts`) and works.
- `tabs/population/workerRows.ts`, `overlays/overlayPainters.ts`: walking
  legs are `TimedPath`s timed in seconds; rides name stations, not lines.
- `movements/holdingsSnapshot.ts`, `tabs/buildings/buildingRows.ts`: station
  platforms are `RailwayStation.storage`, not a station building.
- `tools/saveTransfer.ts`: pass the game data to `loadGameFromJson` and give
  `tooOldToConvert` words.

Tests that come back: `tests/debug/describeMovementsBetween.test.ts`,
`holdingsSnapshot.test.ts` (carries `// @ts-nocheck`), `movementTotals.test.ts`,
and `diagnosticReport.test.ts`, which is also excluded in `vitest.config.ts`
because it cannot load at all; remove that exclusion when it builds.

Every skipped suite uses the shared reason `awaitingInterfacePort`
(`tests/helpers/skipReasons.ts`); search for it to find them all.
