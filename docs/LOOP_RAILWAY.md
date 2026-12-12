# Loop railway

A standalone simulation module (`src/simulation/loopRailway/`, settings in
`src/game-data/loopRailway.ts`, tests in `tests/loopRailway/`) for the next
railway rules. It is not wired into the game yet. When it is, it replaces
`src/simulation/railway/`.

## Rules as built

- **All track is one-way circuits.** Each island has one network. It is a
  directed graph of tiles. Every piece is a straight, a curve, a diverge (one
  way in, two out) or a merge (two in, one out). From any tile a train can
  reach every other tile: there are no dead ends. `findNetworkProblems`
  checks this. Every change keeps it, and the tests check it after every
  operation.
- **Physical rules are the old ones:** the same pieces and curves, a climb of
  at most one level between tiles, bridges straight and level over at most 4
  water tiles, level crossings only square-on, junctions only on plain
  straight track (no curve, bridge, crossing, station or other junction), and
  stations only on plain straight track.
- **The first loop.** On an empty island a drag always becomes a closed loop.
  - If the drag comes back near its start, the loop follows the drag.
  - Otherwise the drag is followed out, and the game finds a different way
    back that keeps the loop round-ish: about a third as wide as it is long,
    and at least 12 tiles. A very short drag makes a square.
  - Trains run clockwise on the map; the game chooses this.
- **Side loops.** All other new track leaves the track at a new diverge and
  rejoins it at a new merge.
  - A drag released in open ground is completed back to the track, rejoining
    further along. The rejoin point is penalised by distance along the track.
  - A drag ending on track snaps to the nearest legal junction place.
  - A side loop may join two different circuits.
  - The direction is chosen so that the side loop runs the short way round
    from where it leaves to where it rejoins. This keeps every diverge and
    merge consistent with the way trains already run.
- **Taking up track.** Track comes up a whole stretch at a time: the plain
  pieces between two junctions, or the whole loop if there are no junctions.
  Picking a junction picks the stretch on its side.
  - Whatever would be cut off from the biggest remaining circuit comes up
    too. This is often everything (see the tests).
  - The track refund is 75%, bridges included.
  - Stations on it are removed and refunded in full.
  - Circuits being built from it are cancelled and refunded in full.
  - Trains on it are set down on the nearest clear track, or taken off and
    refunded in full if there is no room or the cap would be broken.
- **Unfinished circuits** are paid for, then built step by step (as old
  `trackBuildSteps`). Trains use none of a circuit until its last step is
  finished. It then joins the network all at once.
- **First train.** When an island's first loop is completed, the company sends
  a free train (goods wagon plus passenger carriage). This happens once per
  island and is never repeated.
- **Trains route themselves** by supply and demand. Each station platform
  holds:
  - goods lots, each going either to a named station or to "any station
    that wants it";
  - passengers going to a named station;
  - what the station's buildings want.

  When a train is free, or finishes a call, the dispatcher gives it a round:
  - It first sets down what it carries, nearest station first.
  - It then takes jobs in order of urgency: seconds waited, minus half the
    seconds the train needs to get there.
  - Its first job may be anywhere. Later jobs join the round only if they add
    at most 15 seconds.
  - It never exceeds wagon capacity, and splits a load that is too big.
  - A pickup in a round is a promise, so no other train chases that load.

  Trains stop only where they have business.
- **Movement.** The speed and timing values are in game data.
  - Cruise speed is 2.6 tiles/s on the flat, slower uphill.
  - Trains accelerate at 0.4 tiles/s² and brake at 0.6 tiles/s².
  - A stop lasts at least 5 s, plus loading rounds.
  - Trains keep a following gap of 1 tile.
  - At a diverge, a train takes the exit with the least running time to its
    next call.
- **Safety and no gridlock.**
  - No two trains ever hold the same tile.
  - A train enters a junction only together with its clearance run: the
    junction, plus enough plain track beyond it for the whole train. It
    takes all of this or none of it, so it never stands across a junction
    while moving.
  - The first train to reserve a merge goes first. Waiting trains move in
    order of how long they have waited.
  - A train stopping at a station draws forward until its tail is clear of
    any junction, while the platform is still under the train. Where the
    platform sits too close between junctions, the train blocks a junction
    while it stands.
  - **Cap:** the trains' total footprint must be less than the shortest
    circuit. A footprint is the train's length, plus 2 tiles, plus the
    following gap, plus the longest clearance run. A closed chain of trains
    waiting on each other needs a whole circuit full of trains, so with the
    cap no such chain can form. Purchases, refits and circuits that would
    shorten the shortest circuit are refused when the cap would be broken.
- **Idle trains never block.** A train with nothing to do keeps circulating
  towards the busiest station. It may rest there only while no train is
  within 8 tiles behind it and no train anywhere is held up. Otherwise it
  moves on.

### Deviations

- Junctions are limited to plain straight track. The old rule was "straight
  main line", and branches from branches are now allowed.
- The no-gridlock cap is conservative. Because it uses the longest clearance
  run, dense clusters of junctions lower capacity a lot. For example: 4
  two-wagon trains on a 538-tile network whose shortest circuit is 76 tiles,
  with a longest run of 11.
- When the cap allows another train, the purchase can still be refused with
  `noRoomRightNow`, because no clear place exists at that moment.
  Integration should retry or queue it.
- Old platform goods convert to "any station that wants it". Old passengers
  aboard trains come off at their next call, because old trains did not
  record where passengers were going.

## Public functions (`src/simulation/loopRailway/index.ts`)

| Function | In | Out |
| --- | --- | --- |
| `routeCircuit` | ground, railway, `{from, to, through}`, settings, `{availableResources}` | `CircuitRoute`: `plan` (pieces with `entryEdge`/`exitEdge`, `isReturnLeg`, `leavesFrom`, `rejoinsAt`, cost, climbs, bridges, `secondsRound`, refusals), `reachesTarget`, one `stop`, `shortfall`, `affordableAlternative` |
| `planCircuit` | ground, railway, `CircuitRouteInput` | `CircuitPlan` |
| `inputOfPlan` / `layCircuit` | plan or input | the plan again, then `UnfinishedCircuit` + build steps, or a refusal |
| `circuitBuildSteps`, `finishCircuitStep`, `completeReadyCircuits`, `cancelCircuit` | | steps, events, refund |
| `previewTrackRemoval` / `removeTrackStretch` | railway, tile | stretch, `cutOff`, stations, trains to move, cancelled circuits, refund; the result adds moved and refunded trains and the total refund |
| `placeLoopStation`, `removeLoopStation`, `addGoodsToPlatform`, `takeGoodsFromPlatform`, `addWaitingPassengers`, `setStationWants` | | |
| `buyLoopTrain`, `refitLoopTrain`, `removeLoopTrain`, `loopTrainCost`, `findLoopTrainPurchaseRefusal` | railway, wagons | train and cost, or a refusal |
| `advanceLoopRailway` | railway, settings, tick, issueId | `LoopRailwayEvent[]` |
| `passengerJourney` | railway, tile A, tile B | stations to board and alight at, walking distances, expected wait, ride seconds; or a refusal |
| `loopRailwayFigures` | railway, settings, tick | track length, circuits, stations, trains, goods/min, passengers/min, average wait, empty share of goods space, busiest stretch, slowdowns, per-train activity |
| `trainActivityOf` | train | errand (`deliveringGoods`, `takingPassengers`, `fetchingGoods`, `fetchingPassengers`, `circulating`, `resting`), motion, next stations, loads |
| `loopTrackPiecesOf` | railway | pieces with shape, entry and exit edges, `inService`, and laid pieces of unfinished circuits |
| `loopTrainCarPlacements` | railway, train, settings, tilesBack | per-car position, heading, height level, `pitchRadians`, `isLocomotive` |
| `convertOldRailway` | ground, old `Railway`, settings, tick | new railway; removed track, branches, stations and trains; added track; goods and workers to hand back; refund |
| `findNetworkProblems` | railway | problems; empty when the rule holds |

## What replaces what

| Old (`simulation/railway`) | New |
| --- | --- |
| `routeTrack` / `planTrack` | `routeCircuit` / `planCircuit` |
| `layTrack`, `trackBuildSteps` | `layCircuit`, `circuitBuildSteps`, `finishCircuitStep` |
| `trackRemoval`, `trackStretchBetween` | `previewTrackRemoval`, `removeTrackStretch` |
| `stations` | `loopStations` (platform lots with destinations) |
| `trainPurchase`, `trainRefit` | `buyLoopTrain`, `refitLoopTrain`, `removeLoopTrain` |
| `grantFirstTrains` | `grantFirstTrainIfDue` (called by circuit completion and the tick) |
| `advanceRailway`, `loopCirculation`, train overrides and cargo orders | `advanceLoopRailway` with the dispatcher; there are no orders |
| `stationTravel`, `railwayQueries` | `passengerJourney` |
| `railwayPanel`, `railwayCapacity` | `loopRailwayFigures`, `trainActivityOf` |
| `trackPiecesOf`, `trainCarPlacements` | `loopTrackPiecesOf`, `loopTrainCarPlacements` |
| `findRailwayProblems` | `findNetworkProblems` |

Drawing differences:

- Pieces are one-way and carry entry and exit edges.
- Junctions are `diverge` or `merge` instead of `junction`.
- There are no buffer stops or lone pieces.
- Pieces being built are listed with `inService: false`.
- Cars always have the locomotive in front, because trains never turn round.
- Cars carry a pitch.

## What the interface must show

- **Whole-circuit preview while dragging.** Show the drawn part and the
  automatic return leg (`isReturnLeg`) in a different style, with the cost
  and the time round (`secondsRound`).
- **Travel arrows** on every piece and preview piece (`entryEdge` to
  `exitEdge`), with the diverge and merge marked.
- **Stop reasons**, one at a time (`route.stop`), with suggested wording:
  - `noWayBack`: "There's no way back to the track from here. Try ending
    nearer the line."
  - `circuitTooShort`: "That loop would be too small for a train. Drag a
    little further."
  - `startOnTrack`: "Start new track on the railway."
  - `trainsWouldNotFit`: "That would leave too little room for your trains."
  - `cannotAffordCircuit`: "Not enough wood for the whole loop (short by
    …). A smaller loop is possible." Offer `affordableAlternative`.
  - Inherited reasons (`tooSteep`, `throughBuilding`, `bridgeTooLong`,
    `roadCrossingNotSquare`, `offTheIsland`, and so on) keep their old
    wording.
- **Removal preview.** Highlight the stretch and the `cutOff` tiles ("These
  would be left with no way back, so they come up too"). Also show the
  stations, trains and circuits being built that are affected, and the
  refund.
- **Train purchase refusals:**
  - `networkFull`: "Lay more track before adding trains."
  - `noRoomRightNow`: "Waiting for a clear spot on the line…"
- **Figures panel and per-train lines** from `loopRailwayFigures`. Example
  lines: "Fetching 8 wood from Mill Halt for Quarry Halt", "Nothing to do,
  circulating". Slowdowns: steep climb, merge queue, too few trains, and
  unserved station.
