# Loop railway

The game's railway (`src/simulation/loopRailway/`, settings in
`src/game-data/loopRailway.ts`, tests in `tests/loopRailway/`). It replaced
the old two-way, hand-drawn railway; `src/simulation/railway/` keeps only
the track rules both share (ground, tile steps, curves, bridges, the route
grid, the loop survey, train physics).

## Rules as built

- **All live track is one-way circuits.** Each island has one network. It is a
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
- **Stations stay clear of junctions.** A station goes only on a plain
  stretch (the track between two junctions) of at least 7 tiles: what the
  longest train allowed (6 wagons) touches standing at the platform. So a
  train at a platform never stands across a junction. Elsewhere the refusal
  is `tooCloseToJunction`. `legalStationTiles(railway, settings)` lists every
  tile a station may go on now, for highlighting. Side loops keep to the same
  rule: a junction is never placed where it, or the two ends of the side loop
  together, would leave a station less than 7 tiles (the router picks other
  ends; a plan that would is refused with `junctionNotAllowedHere`). A plain
  loop with no junctions holds stations anywhere.
- **Longer trains need longer stretches.** A train with a steel locomotive
  (`steelLocomotive.ts`) may have 8 wagons, which touch 9 tiles at a platform.
  The rule goes by the longest train the railway has: with one of more than 6
  wagons running, stations and junctions keep to its length. Lengthening a
  train is refused (`platformsTooShort`) while any station's stretch is too
  short for it, and by the network's cap as for any train.
- **Track is drawn by hand.** A drag lays track along the finger's own
  trail, a stretch at a time (`routeStretch`). The route search only joins
  the points the finger passed, bridges small gaps, crosses roads square-on
  and keeps slopes gentle; each leg keeps off the legs before, so a line
  never crosses itself. The game never adds a way back or a shortcut.
  - A drag starts from open ground, from an open end of unfinished track
    (built or still being built), or from live track (a legal junction place
    near the finger).
  - It ends on an open end, however near where it began (so a line left a
    tile short can always be finished), on live track (the nearest legal
    junction place; never within 3 tiles of where it began), on its own
    first tile when the
    finger comes back round to it, or else in open ground under the finger.
  - It may not take the last open side of a building (`wallsInBuilding`):
    carts and workers could never get in or out again.
  - When the island cannot pay for it all, the stretch is cut back to what
    it can pay for, and says so. Where the whole line costs more than full
    stores hold, the tag says that, and to lay it a stretch at a time.
- **Dormant track.** Track that is not part of a closed line is built (paid
  for, built step by step) but dormant (`railway.dormantTrack`): no trains,
  no direction, stations on it closed (`railway.closedStations`). Each
  dormant tile records its links (at most two) and, while it is still to be
  laid, the stretch it belongs to (`railway.stretchesBeingBuilt`).
- **Waking.** The moment a dormant line is built and closed it wakes
  (`wakeReadyTrack`, event `trackWoke`):
  - a line that closes on itself on an island with no live track is the
    first loop: trains run clockwise on the map, on every island;
  - a line with both ends joined to live track is a side loop: it runs from
    one end to the other, whichever way keeps `findNetworkProblems` empty,
    the way it was drawn when both do;
  - a closed line that would break a rule (junction too near a station,
    too short, trains would not fit, not joined to the railway, would break
    the network) stays dormant, and the plan's `outlook` says why before the
    finger lifts.
  Its stations open as it wakes. A line joins dormant track only at an open
  end.
- **Taking up track.** Live track comes up a whole stretch at a time: the
  plain pieces between two junctions, or the whole loop if there are no
  junctions. Picking a junction picks the stretch on its side. Dormant track
  comes up a line at a time.
  - Whatever would be left of a broken loop goes dormant rather than coming
    up; a remainder that is a closed line by itself wakes again at once.
  - The track refund is the whole cost, bridges included.
  - Stations on the stretch are removed and refunded in full; stations on
    track that goes dormant close, their goods handed back to the island.
  - Stretches being built from it are cancelled and refunded in full.
  - Trains on track that comes up or goes dormant are set down on the
    remaining live track where there is room, or else go back to store,
    refunded in full.
- **First train.** When an island's first loop wakes, the company sends
  a free train (goods wagon plus passenger carriage). This happens once per
  island and is never repeated.
- **Buying trains never waits on a gap.** A train bought when the cap allows
  it is always sold. If no clear place exists to set it down at that moment,
  it is kept in `railway.trainsOnTheWay` and set down at the first gap, tried
  every tick in the order bought; the tick then reports `trainDelivered`. The
  purchase result says `onTheWay: true`. Trains on the way count towards the
  cap. A refit to no more wagons keeps the train where it is, doing what it
  was doing; a longer refit needs a clear place and is otherwise refused with
  `noRoomRightNow`.
- **Trains route themselves** by supply and demand. Each station platform
  holds:
  - goods lots, each going either to a named station or to "any station
    that wants it";
  - passengers going to a named station;
  - what the station's buildings want.

  When a train is free, or finishes a call, the dispatcher gives it a round:
  - It first sets down what it carries, nearest station first.
  - It then takes jobs in order of urgency: seconds waited, minus half the
    seconds the train needs to get there. Goods a train leaves behind count
    as waiting afresh, so a pile that never empties cannot keep the trains
    from everyone else.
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
  - A train with a stop ahead claims track only as far as the platform and
    draws right up to its stop. On arriving it lets go of anything it held
    beyond, so a standing train never holds a junction.
- **Safety and no gridlock.**
  - No two trains ever hold the same tile.
  - A train enters a junction only together with its clearance run: the
    junction, plus enough plain track beyond it for the whole train. It
    takes all of this or none of it, so it never stands across a junction
    while moving.
  - Junctions serve trains in turn (`junctionTurns.ts`). The train that has
    waited longest goes first, and its turn covers every junction in the
    clearance run it needs, up to the first train already in that run (which
    must be free to move on out of it). No train that has waited less may
    pass those junctions meanwhile. Waiting trains also move first each tick.
  - A train kept waiting 6 s (`detourAfterWaitingSeconds`; 18 s if it has
    calls to make, as a detour takes it round again) by a train that is
    itself held up, or by another's turn, takes any free run on, not only the
    one towards its call, and finds its way from where that leads. It does
    not turn aside for a train that is only calling at a station or passing
    through.
  - A train at a station stands with the platform under it and its tail
    clear of every junction (stations need a 7-tile stretch, above).
  - **Cap** (`trainCapacity.ts` has the full argument). Trains that stood for
    good would stand on plain stretches, packed up to the end of each
    stretch, at most `ceil(length + gap) + 1` tiles each. If some stretch still
    let a clearance run in, the junction before it would have a free run on;
    so would every junction leading there through short free stretches; and
    since every tile reaches every other, the waiting trains would have
    nowhere to stand. So with trains standing for good, every stretch of at
    least `clear` tiles (the longest train's clearance run) has fewer than
    `clear` free tiles, and the trains hold at least
    `track tiles − Σ over stretches of min(length, clear − 1) − junctions`.
    The cap keeps the trains' total below that, so it cannot happen. With no
    junctions the trains would have to fill the whole loop. Each train is
    also counted for room to brake from cruising speed (6 tiles), so a
    network at the cap still flows; without that margin trains packed to
    one per 6 tiles never jammed in the tests but crawled from queue to
    queue. Purchases, refits and lines that would break the cap are
    refused (`networkFull`, `trainsWouldNotFit`). Clearance runs that could go
    round for ever (junctions too close all the way round) allow no trains.
  - What the argument does not cover is a train that keeps moving but never
    arrives: turned aside at the last junction by trains crowding its way,
    round and back again. Spreading idle trains out (below) and the longer
    wait before a loaded train turns aside make it rare, not impossible: in
    a sweep of 160 random networks filled to a train per 20 tiles, no train
    stood still for good, and on one (seed 421) a load was still going round
    after 30,000 ticks.
- **Idle trains never block.** A train with nothing to do keeps circulating:
  the first towards the busiest station, the next towards the next busiest,
  and so on, so they do not all crowd one place. It may rest there only while
  no train is within 8 tiles behind it and no train anywhere is held up.
  Otherwise it moves on.

### Deviations

- Junctions are limited to plain straight track. The old rule was "straight
  main line", and branches from branches are now allowed.
- The no-gridlock cap is no longer the shortest-circuit rule. On the
  538-tile test network the old rule allowed 4 two-wagon trains; the new one
  allows 37 on the same island's 540-tile network (one per 15 tiles), and 32
  and 49 on the 462- and 657-tile networks of the large-island runs. A single
  60-tile loop takes 5 one-wagon trains (it took 7 before), because each
  train is now also counted for its braking room.
- Laying a short side loop can lower the cap (its junctions cut stretches),
  so it can be refused with `trainsWouldNotFit` on a busy network.
- Taking track up checks only the lifted trains against the smaller network's
  cap; trains elsewhere stay even if the smaller network is now over it.
- Old platform goods convert to "any station that wants it". Old passengers
  aboard trains come off at their next call, because old trains did not
  record where passengers were going.

## In the game

- **State.** `GameState.railways` holds one `LoopRailway` per island
  (created with the island's first stretch; `trains/islandRailways`).
- **Commands.** `layStretch` (the line's tiles as drawn, joins included;
  paid in full, built as works through the construction system; a road it
  crosses that is still being built is waited for), `removeTrack` (a stretch,
  refunded in full; whatever is closed after it wakes), `placeStation` /
  `removeStation`, `buyTrain` / `setTrainWagons` / `removeTrain`. The
  interface plans with `routeStretchFor` (a drag) and `planDrawnStretch` (a
  line drawn out in full), and submits `layStretchCommandFor(plan)`.
- **Tick.** `advanceRailways` (`trains/railwaySystem`) runs
  `advanceLoopRailway` for each island; the free first train is granted the
  moment a first loop wakes. Producers' goods go onto
  platforms with `addGoodsToPlatform`, stations' wants are set with
  `setStationWants`, and commuters wait with `addWaitingPassengers` after
  `passengerJourney` has chosen the stations nearest their cottage and their
  work.
- **Old saves.** A version 5 save (the two-way railway) is converted on
  load (`saving/fromVersionFive`): each island's railway by
  `convertOldRailway`, everything taken up refunded in full into the
  island's storehouses with the goods it held; track and station works
  under way are cancelled and refunded; workers waiting for a train stand
  idle; the old *Close the loop* goal drops off the records. A closed main
  line wakes as the first loop, running the way trains ran; an open main
  line and dead-end branches stay dormant for the player to bring round.
  A version 6 save (the game completed each circuit) converts by
  `saving/fromVersionSix`: a circuit still being built becomes a stretch
  being built, its tiles dormant, and wakes as before when finished.
- **Interface.** The drawing tool shows the line the finger draws, with no
  arrows, and says on the tag whether it wakes once built or why not;
  dormant track is drawn dull and unlit with a marker post at each open end,
  and a tap on it explains that the line is not a loop yet. A line waking
  glows briefly with a peal of bells. The goal card nudges: where to start,
  a far point to go out past, and where to bring the line back. Placing a
  station highlights
  `legalStationTiles`; the Remove tool takes up a stretch of track (with
  what it would cut off), a station or a train; the debug window's map
  overlay "Breaks in the railway rule" crosses every `findNetworkProblems`
  tile, and the logistics tab lists them.

## Public functions (`src/simulation/loopRailway/index.ts`)

| Function | In | Out |
| --- | --- | --- |
| `routeStretch` | ground, railway, `{from, through, to}`, settings, `{availableResources}` | `StretchRoute`: `plan` (`lineTiles`, `newTiles`, `startsOn`/`endsOn`, cost, climbs, bridges, refusals, `outlook`: `wakes`, `staysDormant` or `cannotWake` with the reason), `stop`, `reachesTarget` |
| `planStretch` | ground, railway, line tiles, settings | `StretchPlan` |
| `layStretch`, `stretchBuildSteps`, `finishStretchStep`, `cancelStretch` | | the stretch being built and its steps, events, refund |
| `wakeReadyTrack`, `wakingOutlookOf`, `dormantLinesOf` | railway | lines woken (events), what a line would do, the dormant lines with their open ends |
| `previewTrackRemoval` / `removeTrackStretch` | railway, tile | stretch, what goes dormant, stations removed and closed, trains to move, cancelled stretches, refund; the result adds moved and refunded trains and the total refund |
| `placeLoopStation`, `findLoopStationRefusal`, `removeLoopStation`, `addGoodsToPlatform`, `takeGoodsFromPlatform`, `addWaitingPassengers`, `setStationWants` | railway, tile, settings | |
| `legalStationTiles` | railway, settings | every tile a station may go on now |
| `stationStretchTiles` | settings | plain tiles a station needs about it (7) |
| `buyLoopTrain`, `refitLoopTrain`, `removeLoopTrain`, `loopTrainCost`, `findLoopTrainPurchaseRefusal` | railway, wagons | train, cost and `onTheWay`, or a refusal; trains on the way are in `railway.trainsOnTheWay` |
| `advanceLoopRailway` | railway, settings, tick, issueId | `LoopRailwayEvent[]` |
| `passengerJourney` | railway, tile A, tile B | stations to board and alight at, walking distances, expected wait, ride seconds; or a refusal |
| `loopRailwayFigures` | railway, settings, tick | track length, loops, stations, trains, goods/min, passengers/min, average wait, empty share of goods space, busiest stretch, slowdowns, per-train activity |
| `trainActivityOf` | train | errand (`deliveringGoods`, `takingPassengers`, `fetchingGoods`, `fetchingPassengers`, `circulating`, `resting`), motion, next stations, loads |
| `loopTrackPiecesOf` | railway | pieces with shape, entry and exit edges, `inService`; dormant pieces with no direction and, while still to lay, their `stretchId` |
| `loopTrainCarPlacements` | railway, train, settings, tilesBack | per-car position, heading, height level, `pitchRadians`, `isLocomotive` |
| `convertOldRailway` | old `Railway`, settings | new railway; removed stations and trains; goods and workers to hand back; refund |
| `findNetworkProblems` | railway | problems; empty when the rule holds |

## What replaced what

| Old (`simulation/railway`) | New |
| --- | --- |
| `routeTrack` / `planTrack` | `routeStretch` / `planStretch` |
| `layTrack`, `trackBuildSteps` | `layStretch`, `stretchBuildSteps`, `finishStretchStep` |
| `trackRemoval`, `trackStretchBetween` | `previewTrackRemoval`, `removeTrackStretch` |
| `stations` | `loopStations` (platform lots with destinations) |
| `trainPurchase`, `trainRefit` | `buyLoopTrain`, `refitLoopTrain`, `removeLoopTrain` |
| `grantFirstTrains` | `grantFirstTrainIfDue` (called when a first loop wakes and by the tick) |
| `advanceRailway`, `loopCirculation`, train overrides and cargo orders | `advanceLoopRailway` with the dispatcher; there are no orders |
| `stationTravel`, `railwayQueries` | `passengerJourney` |
| `railwayPanel`, `railwayCapacity` | `loopRailwayFigures`, `trainActivityOf` |
| `trackPiecesOf`, `trainCarPlacements` | `loopTrackPiecesOf`, `loopTrainCarPlacements` |
| `findRailwayProblems` | `findNetworkProblems` |

Drawing differences:

- Pieces are one-way and carry entry and exit edges.
- Junctions are `diverge` or `merge` instead of `junction`.
- Live track has no buffer stops or lone pieces; dormant track ends in a
  buffer stop at each open end.
- Dormant pieces, built or still being built, are listed with
  `inService: false`.
- Cars always have the locomotive in front, because trains never turn round.
- Cars carry a pitch.

## What the interface shows

- **The line being drawn.** The ghost follows the finger, with no arrows;
  the tag gives the cost and what the line will do (`outlook`): "Round and
  back: the loop wakes once built", "Back on the line: it wakes once
  built", "Not a loop yet: bring it back round to wake it", or why a closed
  line cannot wake.
- **Stop reasons**, one at a time (`route.stop`), and the tile rules
  (`tooSteep`, `throughBuilding`, `bridgeTooLong`, `roadCrossingNotSquare`,
  `offTheIsland`, `cannotJoinHere`, and so on) in plain words.
- **Removal preview.** Highlight the stretch and what would go dormant, the
  stations and trains affected, and the refund.
- **Train purchases:**
  - `networkFull`: "Lay more track before adding trains."
  - `onTheWay: true`: "Your train is on its way and will join the line at
    the first gap." Show `trainsOnTheWay`; `trainDelivered` says when it
    arrives.
  - Refit `noRoomRightNow`: "Waiting for a clear spot on the line…"
- **Station placement.** While placing a station, highlight
  `legalStationTiles`. `tooCloseToJunction`: "A long train standing here
  would block the junction. Try further along."
- **Figures panel and per-train lines** from `loopRailwayFigures`. Example
  lines: "Fetching 8 wood from Mill Halt for Quarry Halt", "Nothing to do,
  circulating". Slowdowns: steep climb, merge queue, too few trains, and
  unserved station.

## Speed

Measured on a synthetic 52×52 island (2,659 land tiles, rolling hills and a
lake) with a 538–540-tile network (`previewSpeed.test.ts`);
timings vary a little between runs and machines.

| | First loop preview, median / worst | Side loop preview, median / worst |
| --- | --- | --- |
| First version | 3.84 / 18 ms | 8.96 / 32 ms |
| Before this round | 2.0 / 13–16 ms | 5.7–5.8 / 11–15 ms |
| Now | 1.7–2.2 / 6–10 ms | 2.5–3.2 / 4.5–9.5 ms |

What made the difference:
- The leg search's bound now counts each goal's extra cost (the snap and
  rejoin penalties), so with hundreds of places to rejoin it heads for the
  ones worth arriving at instead of fanning out along the track. The bound
  is also leaned on by 1.25, so a leg can come out at most a quarter dearer
  than the cheapest.
- Searches for the way back never enter tiles from which no goal can be
  reached, and the far point is widened at most twice.
- A plan builds the track it would make once, not twice.

Caching the route grid was not needed (about 0.25 ms a preview) and was
left out: a ground object carries no version, so a cache could go stale.
The stop-explaining search already runs only when the leg stops short.

Ticks: 12 trains on 236 tiles average about 0.09 ms. On the large-island
runs (`largeIsland.test.ts`: 12 loops, 10 stations, a train per 20 tiles
of track, 20 minutes of demand then until everything is delivered), 24
trains on 462 tiles average 0.19 ms a tick (worst 2–4 ms) and 33 trains on
657 tiles average 0.28 ms (worst 3–5 ms).
