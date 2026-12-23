# Loopwright Isles — Game Design

*Working title. A casual steampunk transport game for iOS, Android and desktop.*

## 1. Pitch

You run a small railway company on an island in a brass-and-steam ocean world.
You gather basic resources, house and feed the workers who produce them, and
build trains, ships and airships to carry goods and people to where
they are needed. Each new island offers resources the last one lacked.

The tone is relaxed. There is no money, no bankruptcy and no timer. A mistake
only slows you down.

## 2. Design pillars

1. **Transport is the game.** A resource is only useful where it physically is.
   Buildings are paid for with resources stored on the same island.
2. **The player draws the railway.** Track goes exactly where it is dragged,
   and the land pushes back: hills slow trains, water needs bridges. No
   signals, no deadlocks: trains look after themselves (section 8).
3. **You can see it working.** Every worker, wagon load and ship is visible.
   When something is stuck, the player can see where.
4. **Readable on a phone or tablet.** Large touch targets, one clear goal on
   screen at a time. Phones are landscape-first; tablets work in both
   orientations (in portrait the goal card sits under the top bar and panels
   rise from the bottom).

## 3. Core loop

1. Place a producer on its terrain (lumber camp on forest, quarry on rock).
2. Give it workers: build cottages, and keep them fed.
3. Connect it: draw track and stations, buy a train, lay roads so carts
   reach farther.
4. Goods flow to the island's depot; spend them on the next building.
5. Reach a milestone; unlock a new building, vehicle or island.

## 4. World

- A tile grid, mostly ocean, with islands. The rules live on the grid; the
  world is drawn in full 3D with rolling terrain, so the grid is not visible
  except while building.
- Terrain: ocean, shore, grass, forest, rock, fertile soil, iron ore deposit, coal seam, clay bed, copper lode, aether vein, cliff.
- A new game has six islands, generated from a seed:
  - **Home island** — forest, rock and fertile soil. No iron.
  - **Iron island** — iron ore deposits, some rock, little forest, no fertile soil.
  - **Coal island** — dark coal seams under thin scrub, some rock, hardly a
    tree, no fertile soil. It lies south of the other two.
  - **Clay shoals** — flats level with the sea, thick with reeds and standing
    pools, with beds of clay; a copse, a few rocks, no fertile soil. They lie
    south-west, below the home island, and live by their ships.
  - **Copper island** — red rock stained green, with copper lodes, crags and
    a copse or two, no fertile soil. It lies in the far south-east.
  - **Sky island** — a high meadow on a ring of cliffs, all heather and
    flowers, with veins of aether crystal, some rock, a copse or two and no
    fertile soil. It has no shore, so no ship can land and no harbour or
    fishery can stand there; only an airship reaches it. It lies due south,
    beyond the clay shoals. All its land stands nine levels up
    (`standsOnLevels` in `src/game-data/terrainHeights.ts`), and its outermost
    tiles are *cliff*: land, but nothing is built on it.
- The islands are declared in game data (`src/game-data/worldGeneration.ts`):
  what terrain each offers, how large it is, where it sits and which island
  its harbour looks towards. The rules name no island: stores, people and
  railways belong to each island alike, and a sea route joins any two
  harbours on different islands.
- The islands are large: the map is 128 tiles wide and 160 deep, the home island about
  52 tiles across (some 2,000 land tiles) and the iron island about 32
  (some 800), the next three a little smaller, and the sky island about 24. Each terrain comes in many patches spread over the island
  (at home about 11 of forest, 8 of rock and 8 of fertile soil), so the far
  patches are reached by branch lines and stations rather than carts. The
  first forest, soil and rock lie close to the depot, so the first loop can
  stay near the landing. Carts, storehouses and stations keep their reach;
  only the land grew.
- Each later island draws its own random numbers, so a seed's older islands
  are the same with it or without. To keep that so, the map grows only by rows
  at the bottom: a wider map would redraw every river.
- Saves keep the world they were made with: a game begun with two islands
  or three keeps them, and its story leaves out the goals that need the
  others (see section 9); a game begun on the smaller
  islands (64 by 48 tiles) goes on with them, and the oldest saves, from
  before heights, are converted against the small islands' guarantees.

## 5. Resources (vertical slice)

| Resource | Made by | From | Used for |
|---|---|---|---|
| Wood | Lumber camp (on/next to forest) | — | Construction, smelter fuel |
| Stone | Quarry (on/next to rock) | — | Construction |
| Grain (`food`) | Farm (on fertile soil) | — | Feeding workers |
| Fish | Fishery (on the shore) | — | Feeding workers, on any island with a coast |
| Iron ore | Iron mine (on ore deposit) | — | Smelting |
| Iron | Smelter | Iron ore + wood | Construction, final milestone of chapter 1 |
| Coal | Coal mine (on a coal seam) | — | Steelmaking |
| Steel | Steelworks | Iron (2) + coal (1) | Steel locomotives, final milestone of chapter 2; airships and their docks |
| Clay | Clay pit (on a clay bed) | — | Bricks |
| Bricks | Brickworks | Clay (2) + coal (1) | Townhouses, last two goals of chapter 3 |
| Copper | Copper mine (on a copper lode) | — | Brass |
| Brass | Brassworks | Copper (2) + coal (1) | The town clock, last two goals of chapter 4; airships and their docks |
| Aether | Crystal mine (on an aether vein, sky island only) | — | Chapter 5 asks for it at home; the clock tower's aether lamp, and airships that burn it |

Later versions extend the tree: glass, machine parts.

### The land is used up, slowly, and grows back

Every forest, rock, fertile soil and ore tile holds an amount, from bare to
full (`src/game-data/naturalResources.ts`). Each batch a producer makes is
taken from the tiles in its reach (two tiles around it, same island, not
built on), best-stocked and nearest first, so a forest thins outward from
the camp. Tiles grow back a third of the way to full each minute at best,
faster the fuller they are and the fuller their neighbours: a felled tile
among standing trees recovers quickly, a stripped patch only slowly at
first. When the stock in reach falls below 30% of full, the producer slows
in proportion; with less than one batch in reach it stops and says why.
One producer on a decent patch settles about two thirds full for ever; two
or three on one patch strip it in ten to fifteen minutes; a stripped patch
left alone is worth working again after several minutes.

The sea follows the same rule. Every ocean tile holds fish, a fishery works
the ones within three tiles, and any island's fisheries may share a bay.
One fishery on open coast fishes for ever; four side by side empty their
water, and a river one tile wide never holds much. Fish are seen circling
off every fishery, fewer as the water empties.

The inspector
shows the stock in reach, where it is heading, and what would help; a
producer running thin wears a small plaque in the world.

## 6. Buildings (vertical slice)

| Building | Role |
|---|---|
| Depot | Island storehouse. Its contents pay for construction on that island. Home island starts with one, pre-stocked. |
| Harbour | Coastal storehouse and ship dock. Also counts as island storage. |
| Airship dock | Inland storehouse and airship dock, for 100 of each good. Also counts as island storage. |
| Station | Not a building: a platform placed on a straight piece of track (section 8). Its carts serve the buildings they can reach. |
| Cottage | Houses workers. Consumes food. |
| Lumber camp, Quarry, Farm, Fishery, Iron mine, Coal mine, Clay pit, Copper mine, Crystal mine | Producers. Need workers present to produce. |
| Smelter | Converts iron ore and wood into iron. Needs workers. |
| Steelworks | Converts iron and coal into steel. Needs three workers. |
| Brickworks | Converts clay and coal into bricks, two at a time. Needs two workers. |
| Brassworks | Converts copper and coal into brass. Needs three workers. |
| Clock tower | A landmark, one to an island. Whoever lives within 10 tiles of it works 10% quicker. Costs 16 bricks and 12 brass. |
| Aether clock tower | The clock tower with an aether lamp: it shines at all hours and is kept time by within 16 tiles. A standing tower is fitted with one for 10 aether; built new it costs that on top of the tower's own price. |
| Townhouse | Houses 8 workers on a cottage's plot, and eats twice what a cottage does. |

**Island storage rule:** the resources available for construction on an island
are the combined contents of that island's depots and harbours. Track,
stations, roads and trains are paid from it too. Goods on a station's
platform are not storage: carts take them on to a storehouse.

**Nothing is collected by a radius.** Depots and harbours keep three hand
carts each, and stations three; a building is served only if a cart can reach
it (section 8).

**Construction takes time and people.** Placing a building pays its cost and
puts up scaffolding; the building is raised by the island's people and
provides nothing (no storage, homes, work, food, carts or service) until
it is finished. A cottage goes up in roughly 25–40 seconds with a crew, an
iron mine in under a minute, a harbour or smelter in about a minute. The rules are in section 13.

**A cottage can be rebuilt as a townhouse where it stands**, from its panel,
once townhouses are unlocked. It costs what a townhouse costs beyond the
cottage already there (8 bricks). The company's own crew does the work, in
about a minute, and the residents stay at home, fed and at their jobs, all
the while. Nothing else changes until the work is done; demolishing it part
way gives back the cottage and the bricks (`src/simulation/economy/rebuilding.ts`).

## 7. Workers

- Each cottage houses a fixed number of workers. Each worker is a visible
  person with one home and, once assigned, one workplace.
- Unemployed workers are assigned automatically to the nearest reachable
  workplace with a vacancy.
- A worker's day: travel to work, work a shift, travel home, rest.
- Travel: walk if the workplace is within walking range (20 seconds on
  foot); otherwise walk to a station, ride the train, walk from the
  destination station. If no route exists the worker cannot take that job.
- A building produces only while workers are on site, at a rate proportional
  to how many of its posts are filled.
- **Food** is a pooled need per cottage: cottages draw food from a depot,
  harbour or station platform within walking range. Grain and fish feed
  people equally well; a cottage keeps both in its pantry when it can and
  eats them in turn, so fish is eaten even where grain is plentiful. Fed workers work at full speed; hungry
  workers work at half speed. Nobody starves or leaves.
- **The town clock.** Whoever lives within hearing of a finished clock tower
  on their island (10 tiles in a straight line, home to tower) works a tenth
  quicker, at a producer or on a building site, and wherever the job is. It
  multiplies the food rule, so the hungry work at 55% and the fed at 110%,
  which is the most there is: an island has room for one tower, and hearing
  two would be no better (`src/simulation/economy/landmarks.ts`). It has
  nothing to do with the hurry a varied table gives, which brings settlers
  sooner and does not change how anyone works.
- **The aether lamp.** Once the crystal is home, a tap on a standing clock
  tower offers it a lamp for 10 aether, fitted the way a cottage becomes a
  townhouse (`rebuiltFrom`). The clock goes on being heard meanwhile; after it,
  homes within 16 tiles keep time by it. The hurry stays a tenth. The two count
  as one landmark, so an island has one or the other, and demolishing it gives
  back the lamp with the tower.
- **Builders.** A worker with no job who can reach a construction site
  joins its crew and builds it, keeping the same daily rhythm, travel and
  food rules as any job; when the building is finished the crew take up its
  posts first and the rest are free again. Workers with a job are never
  pulled off it to build.
- **Settlers.** A finished cottage starts empty. Settlers arrive one at a
  time on an island that has a spare bed, food within reach of it and work
  to do (free posts or building sites), sooner when the people already there
  are well fed, and up to a quarter sooner again when their tables have both
  grain and fish (the only thing variety does). They come ashore at the harbour, or at the depot on an
  island without one, and walk to their new home; where no walk leads there
  (a river in the way) the company's boat sets them down at the door.
- **Pace.** Workers stroll: about 0.4 tiles a second, so passing a building
  takes a couple of seconds and a full 8-tile walk about 20 seconds. A train
  is roughly ten times faster, which is why a workplace beyond a short walk
  is worth a station at each end. Shifts are long (150 s) and rests unhurried
  (40 s), so a worker spends most of the day at work even with a walk.

## 8. Transport

Most of the fun of a transport game is planning and laying track well. The
player, not the game, decides where the railway goes, and the land pushes
back: hills slow trains, water needs bridges, and a longer flat route may
beat a short steep one.

1. **The player draws the line.** Track is laid along the finger's own
   trail, a stretch at a time; the game only keeps it legal (round
   buildings, over small gaps, gently up hills) and decides when a line is
   live.
2. **All live track loops.** Track wakes only once it is a loop: a line
   brought back round to where it began, or carried back onto the railway.
   Until then it is built but dormant, so trains can always get round. Any
   number of trains share the network.
3. **The land matters.** Height, water and existing buildings shape every
   route, and the game shows what a route will cost and how fast it will run
   before the player commits.
4. **No signals, no deadlocks, no orders.** Trains route themselves by
   supply and demand; the player plans track, stations and trains, never
   directions, orders or timetables.
5. **Goods and people move visibly.** Nothing is collected by an invisible
   radius: carts and workers travel along roads and open ground.

### The land
- Every tile has a **height level**: 0 at the shore and beside water, rising
  inland to low hills of 3–4 levels; rock stands higher. Neighbouring tiles
  never differ by more than two levels.
- The home island is cut from sea to sea by a river, leaving two pieces big
  enough to build on; the clay shoals have no hills at all; the other islands have an inlet reaching inland. All are
  narrow enough to bridge and keep clear of the island centre and the depot.
- Heights and waterways are part of the game state, generated from the seed
  (a seed whose land misses a guarantee is tried again with a derived seed).
  The 3D world draws the same heights the rules use.
- World generation guarantees that the home depot's carts reach a site for a
  lumber camp, a farm and a quarry over the real land; that on each island a harbour
  site facing the other island has carts that reach a site for the building
  that island's harbour must serve (an iron mine on the iron island, a
  coal mine on the coal island, a clay pit on the clay shoals, a copper mine on the copper island, a smelter at home; the sky island neither owes nor is owed a harbour site); and that on every island a loop of track can be built
  that passes near each terrain (and the depot, or a harbour site facing
  home).

### Laying track
- The player drags the line where it should run (see "Drawing track and
  roads"); the track follows the finger. While dragging, a preview shows
  the line, its **length**, its **cost**,
  its **steepest climb**, any **bridges**, and, if it stops short, the one
  thing that stops it there.
- Confirming pays the whole cost from the island's storage and lays the
  track as **works** (see "Built over time").
- **Dormant track.** Track that is not yet part of a loop is built but
  dormant: dull, unlit rails with a marker post at each open end, no trains,
  no direction arrows, and any station on it closed. A tap explains: "This
  line is not a loop yet. Bring it back round to wake it."
- **Waking.** The moment a built line closes on itself (the island's first
  loop) or has both ends joined to live track (a side loop), it wakes: the
  game gives it its direction (a first loop runs clockwise on the map; a
  side loop runs from where it leaves to where it rejoins, the way it was
  drawn where the rules allow), arrows appear, its stations open, and it
  glows a moment to a peal of bells. A closed line that would break a rule
  (a junction too near a station, too short for a train, too little room for
  the trains) stays dormant, and the tag says why before the finger lifts.
  The free first train comes when the first loop wakes.
- Track comes up a stretch at a time with the Remove tool (the plain track
  between two junctions, a whole loop without any, or a dormant line), for
  its whole cost back. What is left of a loop it breaks goes dormant, its
  trains back to store with their cost refunded where no live track has
  room for them.
- **Gradient:** neighbouring track tiles may differ by at most one height
  level (a *slope*).
- **Bridges:** track over water is a bridge: straight, level, at most four
  tiles of water, and dearer per tile (8 wood and 6 stone against 2 wood
  and 1 stone).
- **Crossings:** track may cross a road at right angles (a level crossing).
  Track never crosses other track except at a junction, and never passes
  through buildings.

### Drawing track and roads
- **Along the finger.** A drag lays track along the finger's trail, tile by
  tile. The game joins the tiles the finger passes, bridges water within
  the span, takes the gentle way up a hill, goes round buildings and tiles
  promised to other works, and crosses roads square-on as level crossings.
  It never adds a way back or a shortcut the finger did not take, and a
  line never crosses itself.
- **Where a line may start and end.** On open ground, on the open end of an
  unfinished line, or on live track. On live track the ends snap to the
  nearest place a junction may go: plain straight track, square to the
  side, clear of curves, stations, bridges, crossings and other junctions,
  so aiming at a corner joins at the nearest straight piece. A finger
  brought back round to where the line began closes it.
- **The tag says what the line will do.** Wake once built ("Round and back:
  the loop wakes once built", "Back on the line: it wakes once built"),
  stay unfinished ("Not a loop yet: bring it back round to wake it"), or,
  for a closed line that cannot wake, why not.
- **Never a bare refusal.** If the line cannot go all the way, the preview
  offers the part that can be built and says in one plain phrase why it
  stops: water too wide, too steep, blocked, cannot afford more, or another
  island. The reason is the real obstacle (the wide water, the steep step,
  the track in the way), shown where it lies, not merely the first thing on
  a straight line.
- **Roads** are routed the same way: round buildings, over existing road
  for free, across track as level crossings where one may go (a plain
  straight piece at right angles, not beside another crossing), over narrow
  water (and over existing road bridges), within one level a tile. A road drawn to a building or station ends
  at its door, the open tile beside it nearest the start.
- **Remove.** One tool takes away anything built: dragging along a road
  marks the stretch between the ends; tapping a building, station, train or
  track marks it in red with everything that would come back (for track,
  the stretch, and what would go dormant), and a second tap takes it.
  Everything is refunded in full.
- Track runs in four directions only; diagonal track is not in this round.

### One railway per island
- Each island has one railway network; its live track is made only of
  one-way loops: from
  any tile a train can reach every other, so there are no dead ends and no
  train ever turns round.
- **The first loop** is at least twelve tiles, so it holds a train with room
  to move. Every later line wakes as a side loop from the track back to it;
  a side loop may join two loops.
- **Stations** are platforms on plain straight track, on a stretch between
  junctions of at least seven tiles (what the longest train touches standing
  at the platform), so a train calling there never stands across a
  junction. While placing a station the legal tiles are highlighted. A
  station holds goods on its platform, keeps three carts, and is where
  workers board.

### Trains
- **The first train comes with the loop.** On every island, the moment its
  first loop of track is finished, the company sends a train free of charge
  (a locomotive with a goods wagon and a passenger carriage), set down on the
  loop ready to run. It comes once per island and is remembered in the save.
  So no player is ever asked for stone or wood to get a first train.
- Further trains are bought (a locomotive) and the player chooses each
  train's wagons (goods wagons of 10 units, passenger carriages of 8 seats,
  at most six, or eight behind a steel locomotive). More wagons carry more and climb more slowly. A network
  takes as many trains as it can hold without ever jamming; a train bought
  when there is no gap to set it down is on its way and joins at the first
  gap.
- **Steel locomotives.** Any train can be fitted with one from its panel, for
  10 steel from that island's stores. It pulls eight wagons instead of six and
  30 tonnes uphill instead of 18 before it slows. Longer trains need longer
  plain stretches at the stations (docs/LOOP_RAILWAY.md); where a platform is
  too short the train is refused the extra wagons and told why. Taking the
  train off the line refunds the steel too.
- **Trains route themselves.** Goods wait on platforms, each lot bound for a
  named station or for any station that wants it; workers wait for a named
  station; each station knows what its buildings want. A free train is
  given a round of calls: first setting down what it carries, then the most
  urgent loads, picking up only where it adds little time. Trains stop only
  where they have business; with nothing to do they keep circulating.
- **Commuters** walk to the station nearest their cottage, ride, and walk on
  from the station nearest their work.
- **Hills:** a train's speed on each tile depends on the slope and its
  weight: slower uphill, a little slower on bridges, full speed on the flat
  and downhill. Trains start and stop gently.
- There are no directions to set, no orders and no timetables. The railway
  panel shows goods and passengers moved a minute, the average wait, how
  full the goods wagons run and where trains are slowed down.

### Roads, carts and walking
- **Roads** are cheap paths (one stone a tile) drawn the same way as track.
  They may climb one level a tile, cross water on short bridges (two tiles),
  and cross track at right angles.
- **Walking:** workers walk 0.4 tiles a second off-road, twice as fast on
  roads, and half as fast up a slope off-road. Walking range is 20 seconds,
  measured in time, so roads extend how far people can live from work,
  stations and food.
- **Hand carts replace the collection radius.** Depots and harbours keep
  three carts each, and so do stations. Carts carry five units, fetching producer
  output and delivering supplies, three times faster on roads than across
  open ground. A building is served only if a cart reaches it within 20
  seconds one way — so a road is what brings a distant quarry into reach.
- **Goods are never stranded.** Where no storehouse, and no station a train
  calls at, takes a producer's output within that range, the nearest
  storehouse on the island (by cart, however far) fetches it anyway by a
  long haul at the usual off-road pace; buildings nothing in range can
  supply (an empty cottage pantry, a harbour whose ship wants goods no
  storehouse in range can send) are long-hauled to the same way, the good they
  are shortest of first. A producer
  that has run out of inputs with no more in reach has its last goods
  fetched even when they do not fill a cart. Long hauls only go to carts left
  idle once every job in range has been handed out, so they never take a
  cart from nearer work, and they are slow enough that a road, a nearer
  depot or a station with a train is still well worth building. This keeps
  an island out of dead ends such as a full quarry beyond the depot's range
  with no stone left to build a road or buy a train. The goal card never
  advises knocking down the only producer of a good the island is out of
  (unless it has worked out the land in its reach and makes nothing), and
  waits rather than advising a refund while carts are long-hauling food to
  a pantry nothing is in walking reach of.
- **Producers need land to work.** The goal card suggests producer sites
  with at least four full tiles' worth of their ground in reach first
  (`soundSiteTilesOfGround`), never a site with less than one batch left,
  and never a site no cart can get to at all. A producer that has worked out
  its land (or had it built over) counts as not working: the card advises
  a refund for it and a fresh one on unworked ground; its hands do not hold
  back the farmhands' rations that let settlers come to an island with no
  food.
- A producer keeps working while a cart is on its way for its goods: it
  starts the next batch as long as it will have room once the cart has
  been, and a finished batch waits for room rather than being lost. A farm
  whose store holds less than two harvests no longer stands idle for every
  cart round trip.
- Who serves whom: output goes to the quickest storehouse in reach with
  room, else to the quickest station in reach that a train calls at. A
  consumer is supplied by the quickest hub with goods to spare: a
  storehouse's stock beyond what its own buildings want (a harbour keeps one
  hold load of each good its ship loads), or all of a station's platform
  stock. A station's goods beyond what trains and its consumers want go on
  to a storehouse.
- A consumer is given the good it is shortest of (for what it wants) first,
  so a good that keeps coming never crowds out another it also needs.
- A cart that comes home with goods its full home cannot take carries them
  on to a building in its reach that wants them, or to a storehouse with
  room, rather than standing loaded and idle.
- Buildings and stations are entered only across an edge from open ground;
  carts and walkers never cut diagonally past them.
- **Carts keep off the rails.** A cart crosses a line, square or at a level
  crossing, but never runs along plain track (on a road over a level
  crossing it may). Walkers may follow the track. Carts are not limited to
  roads: open ground is slow but allowed, so the first wood and food come
  in before any road, and a road is what brings the far buildings in.
- "Would a road help?" suggests a road to a hub that would really serve the
  building (a storehouse, or a station a train calls at), or, only where no
  such road helps, to any station. A suggested road may cross the railway
  square-on as a level crossing.
- The player can see every cart, and a building's panel says which
  storehouse or station serves it, how long the trip takes, and whether a
  road would help.

### Built over time
Track, roads, bridges and stations are works like buildings: paid in full
when confirmed, then built piece by piece from the end nearest existing
track or road, by the island's company crew and jobless builders. Each
finished piece is part of the world at once; trains and carts use only
finished pieces. Cancelling works refunds in full whatever is not built yet.
The player need not wait for the crews: new track or road may be drawn on
from works under way, leave from them or cross them. It is queued behind
those works, built once they are finished, and cancelled with them.

### Ships
- Drag from one harbour to another to create a **sea route** with one ship.
- Ships are slow and carry a lot.
- The player chooses the cargo manifest for each direction (for example:
  outbound food and wood, return iron ore). This is a deliberate decision.
- Closing a route gives everything back: the vessel's cost, if it had one,
  and the goods aboard go into the stores of the island the route was opened
  from (piled above the limit if they do not fit).
- While a route is dragged from dock to dock, holding the pointer near the
  edge of the screen moves the view on, for two docks seldom fit on one screen.

### Airships
- The **airship dock** (10 steel, 20 bricks, 10 brass) opens with *The town
  clock*. It is a storehouse with a high deck, and stands on any ordinary
  land: no shore needed. Like a harbour, any one island may pay for it, and
  settlers land there where an island has no harbour.
- Drag from one airship dock to another to open an **air route**. That builds
  its airship (12 wood, 6 steel, 8 brass) from the stores of the island it
  sets out from; closing the route gives all of it back. Sea routes stay free.
  Charted from the build dock, it sets out from the island in view if that
  can pay, otherwise from a dock whose island can.
- The first dock on the sky island needs nobody there: home pays for it, as
  for a first harbour, and the company's pioneers raise it.
- An airship flies a straight line over land and sea, as fast as a steamship
  sails. Its hold is smaller (24 against 60) and it stays longer at the dock
  (14 seconds against 6), so it is for places a ship cannot reach, or where
  the way round by sea is long. It flies higher over the sky island.
- In every other way it is a ship: the same manifests, loading, unloading and
  panel. A route keeps no vessel kind of its own; the docks it joins decide
  (`berths` in `src/game-data/buildings.ts`, `src/simulation/shipping/vessels.ts`).

- **Aether-lit airships.** An airship that leaves its home island while the
  stores there hold aether takes 1, hangs out its lamps and flies a quarter
  faster, out and back. With none to spare it flies at its usual speed;
  nothing waits for aether. It is taken before the hold is loaded, so the last
  crystal goes to the lamps. Closing the route in mid-trip gives the crystal
  back (`quickeningFuel` in `src/game-data/vehicles.ts`,
  `src/simulation/shipping/vesselFuel.ts`).

### Not in this round
Signals, passing sidings, tunnels, terraforming, road vehicles, and railways
that join two islands.

## 9. Progression (the story in chapters)

Goals come one at a time, in chapters; the goal card says which ("Chapter 2 ·
Goal 2 of 4"). A chapter closes with a screen of its own, and play goes on.

### Chapter 1: a railway and an iron island

The chain teaches the railway one idea at a time: draw a first loop with
two stations (the loop brings the free first train), let the train work, lay
a road, reach farther with a side loop, then go overseas. No goal asks the
player to buy a train.

| # | Goal | Asks for | Unlocks |
|---|---|---|---|
| 1 | *A first line* (`firstLine`) | two stations on the home island's railway | — |
| 2 | *The iron horse* (`ironHorse`) | the free first train arrives; 20 goods or riders set down by trains | — (celebrated) |
| 3 | *A road inland* (`roadInland`) | 40 goods brought in from a building only a road puts in cart reach | — |
| 4 | *Reach farther* (`reachFarther`) | 3 tiles of side-loop or bridge track | Harbour |
| 5 | *A harbour* (`harbourBuilt`) | a finished harbour on the home island | Fishery |
| 6 | *Set sail* (`setSail`) | 55 goods landed on the iron island | Iron mine |
| 7 | *A foothold* (`foothold`) | an iron mine on the iron island completes a batch | Smelter |
| 8 | *The first pour* (`firstPour`) | 35 iron stored on one island | — (celebrated; closes chapter 1) |

### Chapter 2: the black isle

| # | Goal | Asks for | Unlocks |
|---|---|---|---|
| 1 | *Cast a net* (`castANet`) | 8 fish eaten in cottages | — |
| 2 | *The black isle* (`blackIsle`) | a finished harbour on the coal island | Coal mine |
| 3 | *Coal comes home* (`coalHome`) | 30 coal in the home island's stores | Steelworks |
| 4 | *First steel* (`firstSteel`) | 12 steel in the home island's stores | — (celebrated; closes chapter 2) |

The coal island is settled as the iron island was: home pays for the harbour,
the ship brings wood, stone and food for a cottage and a mine, and coal comes
back. It has no soil, so its people eat what is shipped or what a fishery there
catches. A goal can need an island (`needsIsland` in
`src/game-data/milestones.ts`); a world without that island leaves the goal
out, along with any building only that goal opens, so a game begun with two
islands plays *Cast a net* and then ends its story there with a word about
starting a new one, and a game begun with three ends at *First steel* the
same way.

From a settled home island with chapter 1 done, a scripted player who only
obeys the goal card finishes chapter 2 in about 20 to 23 minutes on the six
seeds measured, with the iron in the harbour (tests/guidance/followingChapterTwo.test.ts). Played from a new game the same
way, the first steel comes after 53 to 71 minutes on seeds 1 to 5 and 106 on
seed 6, whose town is short of wood.

### Chapter 3: the reed shoals

| # | Goal | Asks for | Unlocks |
|---|---|---|---|
| 1 | *The reed shoals* (`reedShoals`) | a finished harbour on the clay shoals | Clay pit |
| 2 | *Clay comes home* (`clayHome`) | 30 clay in the home island's stores | Brickworks |
| 3 | *First bricks* (`firstBricks`) | 24 bricks in the home island's stores | Townhouse |
| 4 | *A street of townhouses* (`brickStreet`) | 3 townhouses finished on the home island | — (celebrated; closes chapter 3) |

The shoals are settled just as the coal island was, and share its advice
(`src/interface/guidance/miningIslandAdvice.ts`). The brickworks
is raised as the steelworks was (`worksGoalAdvice.ts`): near the stores that
hold the clay and the coal, with more of each sent for as it runs low. If
goods or food lie where neither cart nor train can bring them, the guide says
so and offers to stake out a road, over a bridge if a river is in the way
(`roadBetween.ts`).

From a settled home island a scripted player who only obeys the goal card
brings clay home in 8 to 17 minutes on the six seeds measured, and has its
street of townhouses after 22 to 35. On seeds 1, 2 and 6 a river parts that
start's depot from its harbour, and the road the guide offers is what brings
the goods across. The straight run from a new game is checked on seed 3
(tests/guidance/followingChapterThree.test.ts).

### Chapter 4: the green isle

| # | Goal | Asks for | Unlocks |
|---|---|---|---|
| 1 | *The green isle* (`greenIsle`) | a finished harbour on the copper island | Copper mine |
| 2 | *Copper comes home* (`copperHome`) | 30 copper in the home island's stores | Brassworks |
| 3 | *First brass* (`firstBrass`) | 12 brass in the home island's stores | Clock tower |
| 4 | *The town clock* (`townClock`) | a finished clock tower on the home island | Airship dock (celebrated; closes chapter 4) |

The copper island is settled as the coal island and the shoals were, with the
same advice. From a home island with chapter 3 done, a scripted player who only
obeys the goal card has the copper home in 10 to 16 minutes on the six seeds
measured (tests/guidance/followingChapterFour.test.ts); playing on from the
start of chapter 3, it takes 13 to 25 minutes after the street stands.

The brassworks and the clock are advised in
`src/interface/guidance/brassGoalAdvice.ts`; the tower's place is a short walk
from the home with the most others about it. For a player who came by way of
chapter 3, with coal and bricks already coming in, the clock ticks 5 to 8
minutes after the copper is home (measured on the same seeds). The prepared
start of the test has neither, so there the player settles the coal island and
the shoals as well, and takes 37 to 61 minutes over the whole chapter.

### Chapter 5: over the top

| # | Goal | Asks for | Unlocks |
|---|---|---|---|
| 1 | *Raise the airship dock* (`raiseTheDock`) | a finished airship dock on the home island | — |
| 2 | *First flight* (`firstFlight`) | 20 goods set down on the sky island, so a dock stands there and an airship has called | Crystal mine |
| 3 | *The crystal comes home* (`crystalHome`) | 20 aether in the home island's stores | The clock tower's aether lamp (celebrated; closes chapter 5) |

The sky island is settled with the same advice as the other mining islands
(`miningIslandAdvice.ts`), from airship dock to airship dock. Before each dock
and the airship, the advice sees that enough steel, bricks and brass are made
(`skyGoalAdvice.ts`, `worksGoods.ts`). Played on from the end of chapter 4 by a
player who only obeys the goal card, the crystal is home 33 to 40 minutes
after the clock first strikes on the six seeds measured
(tests/guidance/followingChapterFive.test.ts). In that start the iron island
is still bare, so 10 to 17 of those minutes go on settling it for steel, which
a player who came by way of chapter 1 has long done. A game from before the
sky island ends its story at the town clock, and says so.

### How goals work

*Close the loop* was a goal of its own while track could run as an open
line; now that all track loops it is gone, and older saves drop it from
their records.

Depot, cottage, lumber camp, quarry and farm are available from the start
(the quarry because stations and buildings need stone; track costs wood
only, so the loop that brings the free train never waits on stone).
Track, stations, trains and roads are never locked. Counted goals (loads, goods) count only
what happens while that goal is on screen, so none completes the moment the
previous one does. *The iron horse* counts what trains set down, goods and
workers riding to their work alike: trains run only when something is
wanted somewhere, so the goal is what a working train does of its own
accord. Where every producer is already in the depot's reach, the goal card
leads the player to a station beyond it and a lumber camp or quarry by that
station, which gives the train its first loads.

**Pace: relaxing for a casual player.** The slice should feel unhurried,
never grindy: there is always something maturing to watch (a building
going up, settlers arriving, goods piling up, a train ambling round) rather
than an empty screen to wait on. Trains are pleasant to watch, not a blur
(2.6 tiles a second on the flat, six seconds at each station). The target
is the first pour in about 40–50 minutes of game time at 1×, the home
island (up to *A harbour*) in about 22–28 of them; the 2× and 3× speeds are
there for a brisker game. A player who does exactly what the goal card says
on each of the seeds 1 to 12 reaches the first pour in 34–53 minutes (mean
42), with the home island done in 13–26 (mean 18): the total is on target,
the home island a little quicker than aimed at.
`tests/guidance/followingTheGoalCard.test.ts` prints these figures for every
seed and fails only if a game or a single goal becomes a slog
(`tests/guidance/pacing.ts`). Minutes per goal:

| Goal | Mean minutes | Range over the seeds |
|---|---|---|
| A first line | 1.9 | 1.1–5.0 |
| The iron horse | 5.8 | 4.0–13.8 |
| A road inland | 7.4 | 2.8–15.8 |
| Reach farther | 0.1 | 0.1–0.3 |
| A harbour | 3.1 | 1.5–8.3 |
| Set sail | 7.1 | 4.3–11.5 |
| A foothold | 4.1 | 1.3–7.6 |
| The first pour | 12.4 | 10.4–17.0 |
| **Home island** | **18.4** | 12.9–26.1 |
| **Total** | **42.0** | 33.5–53.1 |

The slower pace comes from larger counted goals, somewhat slower
production and building, settlers arriving at a calmer rate and slower
trains, not from multiplying every timer.

The spread between seeds comes mostly from *The iron horse*, *A road inland*
and *Set sail*: how near wood and stone lie to the depot, and how soon the
stores fill up. The pace is balanced in `src/game-data` (build times, production,
carts per station, the counted goals), not by special rules.

One goal is shown at a time on the **goal card**: its title, one line about
it, a progress bar, what it unlocks, and the guide's advice for the next
step. The advice is always something the player can do now or a plain
statement of what they are waiting for:

- **Next up** — a concrete step ("Lay track past the depot"). A tap
  flies the camera to the best site and starts placing, with the building's
  ghost already standing on that site; for track, a sea route
  or the ship's load, a tap does it at once.
- **Hitch** — something blocks progress (a producer nobody collects from, a
  workplace nobody can reach, a cottage with no food in reach, the stores
  too thin to build what is needed). A brass gear with a "!" floats over the
  building at fault. A tap goes to the building and starts the fix; with no
  other way out it offers to demolish for a full refund.
- **Meanwhile** — waiting on goods already on their way, with the count,
  on a crew still raising a building ("the crew is still raising the
  cottage: about 40 seconds to go"), or on settlers coming to spare beds.

The worker count in the top bar opens the **population overview**: per
island, who is working, building or idle (and why: no free posts, or none
within reach), who is fed or hungry, the typical trip to work, posts filled,
empty and still being built, spare beds, settlers walking in and what holds
more back. Each figure that points at a hitch opens into one line of
explanation and the same one-tap step the goal card would give. The same
balance (more posts than people, more people than posts, settlers held back)
feeds the goal card's advice while it would otherwise only wait.

The build menu shows locked buildings with a padlock and the goal that opens
them, and marks the building the advice suggests as "Next step". A producer
that no cart reaches says how to fix it (a road, a station, a storehouse),
with a button that does. A scripted player who only obeys the goal card is
to finish the slice from several deliberately wrong starts (tests/guidance).

For the railway the goal card has a first loop in mind: the shortest it
can find out from the depot to the forest and rock beyond the depot's
carts (to their nearest edge, or past whole patches), with one station by
the depot and one out there, so the free train has goods to fetch from the
start. While the stores are far short of the wood the loop costs, it
suggests another lumber camp or two in the depot's reach first. Where the
player drew their own track, it works with what is there: a side loop to
make room when the track has no straight stretch for a second station far
enough from the first, and, when every producer is already in a
storehouse's reach so the train has nothing to carry, a station out beyond
the storehouses' carts with a lumber camp or quarry beside it, on a side
loop out there if the track has no such place.

## 10. Art direction

- **Real 3D, natural and warm.** Stylised low-poly models under soft, natural
  lighting: a low sun, long soft shadows, atmospheric haze towards the horizon,
  gentle colour grading. The world should feel like a living miniature, not a
  board of tiles.
- **Living surfaces.** Animated shader water with depth-tinted shallows, foam
  along the shore and sun glints; terrain that blends smoothly between grass,
  sand, rock and soil; trees and crops that sway; steam and smoke that drift.
- **Steampunk identity.** Brass, copper, riveted iron and teal patina; chimneys,
  gears, pipes and gaslit windows that glow as evening light warms the scene.
- **Scales to the device.** Quality tiers so that a mid-range phone runs
  smoothly and a desktop gets the full shadows and post-processing.
- Models are built in code for now and can be replaced one at a time by
  artist-made glTF models without touching game rules. See docs/ART_GUIDE.md.

## 11. Controls

- One-finger drag or left-drag on the map: pan. Pinch or mouse wheel: zoom;
  zoomed fully out the whole home island is in view. A new game opens close
  in on the depot and the landing.
- Two-finger twist or right-drag: rotate the view. The tilt eases flatter as
  the camera zooms in.
- Build menu: pick a building, tap a valid tile (valid tiles are highlighted
  on the ground).
- Track and roads: choose "Track" or "Road" and drag across the ground; the
  track follows the finger, and the preview shows length, cost, steepest
  climb, bridges, anything in the way, and whether the line will wake.
  Lifting the finger builds it; Undo calls it off. A line is carried on
  from its open end by a drag from there.
- Stations: choose "Station" and tap a highlighted tile of track.
- Trains: choose "Train" or tap the railway to open its panel: buy a train
  and choose its wagons. Trains need no orders.
- Works under way can be tapped and cancelled; what is not yet built is
  refunded.
- The build dock sorts what can be built by what the player is doing: Rails,
  Roads, Harvest (what is grown or gathered: lumber camp and farm), Mines (what
  is dug: quarry, mines, clay pit, crystal mine), Works (what turns goods into goods), Town (homes, storehouses and the clock tower) and
  Sea (what stands on the shore, the fishery among them, and every dock, the
  airship's too, with the sea and air routes). A tray holds six
  cards at most, which fit without scrolling on all but the smallest phones; there the tray scrolls; the sorting follows from game data.
- Remove: the build dock's last button, one tap from anywhere. Drag along
  road to take a stretch up (a short one comes up as the finger lifts, a
  long one waits for "Take it up"); tap a building, station, train or track
  to mark it, then tap it again (or "Remove it") to take it away. The
  tag beside it says exactly what comes back ("+10 wood"): the whole cost
  and any goods held. A removal the rules forbid says why in plain words.
- Drag from harbour to harbour to open a sea route, or from airship dock to
  airship dock to open an air route.
- Tap anything: an inspection panel shows what it has, needs and is waiting for.

## 12. Out of scope for the vertical slice

Save slots beyond a single autosave, localisation, monetisation, multiplayer.

## 13. Rules settled for the vertical slice

Decisions the sections above left open. Numbers live in `src/game-data`.

- **Harbours are shipped in.** A harbour may be paid for from any one
  island's storage (its own island first). That is how the player gets a
  foothold on the iron island, which starts with no storehouse. Every other
  building is paid from its own island's storage.
- **Depots and harbours keep carts like stations do**, so the first wood
  reaches the depot before there is a railway.
- **Placement:** one building per tile, never on track, a road or works.
  "On or next to" means the tile or any of its eight neighbours. A harbour
  stands on shore with ocean along one of its four edges.
- **Construction.** Placing a building pays its full cost and opens a
  construction site holding the work it needs (`constructionWorkSeconds` per
  kind, in builder-seconds). Each second a site gains the work of the
  island's **company crew** plus that of each builder on site, at most
  `mostBuildersPerSite` of them, each at their work speed (half when hungry).
  Builders are jobless workers who join the nearest reachable site that has
  room; they are listed on the site, not given its posts, and keep the usual
  day. A site provides nothing at all. When it is finished its builders take
  its posts first and the rest are released. Demolishing a site refunds the
  full cost. A sea route to a harbour still under scaffolding is refused
  until it is finished. Track, stations and roads are works (section 8):
  the same crews build them, a step at a time. The starting depot stands
  complete; saves from before construction load with every building complete.
- **Nothing is ever left unbuilt for want of people.** The company crew
  works on every site whether or not anyone helps: slowly (the standing
  crew) on an island where people live, briskly (the pioneer crew) on one
  where nobody lives yet. That covers the opening, before the first
  settlers, and the iron island, whose harbour and first buildings go up
  before anyone can live there.
- **Cottages start empty; settlers come.** On each island, settlers arrive
  one at a time (every `secondsBetweenSettlers`, down to
  `secondsBetweenSettlersWhenWellFed` as the share of fed residents rises,
  less up to `hurryFromVariedFood` as the share with two foods in the pantry
  rises)
  while it has a spare bed in a finished cottage, food within reach of that
  bed (in its pantry or a stocked depot, harbour or station a walk away), and
  more work than jobless hands (free posts plus room on building sites and
  works). Only jobless workers who could get to some of that work count
  against it (and settlers still walking home), so a workplace nobody can
  reach still draws settlers to the cottages that can.
  With no food in reach of a spare bed nobody comes, with one exception so a
  starving or empty island can always recover: while nobody on the island
  works a farm or fishery, settlers come for its free posts even with no food,
  to a bed from which they could get to it (any bed where nobody lives
  at all); the first farmhands bring their own rations. They land
  at a finished harbour, or else at a storehouse, and walk home (or are set
  down at the door where no walk leads there); they are
  ready for work on arrival. Arrivals are counted in whole settlers, so the
  rule is deterministic.
- **Workers stay on their home island.** Ships and airships carry goods, not
  people; new settlers simply arrive at an island's harbour or airship dock.
- **Demolition** refunds the full cost plus the building's stored goods into
  the island's other storehouses; what does not fit piles above the oldest
  storehouse's limit, so a refund is never lost. An island
  always keeps one storehouse. A harbour on a route must have the route
  removed first. Removing a station refunds it in full and puts its
  platform goods into island storage; removing track, roads or a train
  refunds their whole cost. Every removal is also one tap away in the build
  dock's Remove tool (section 11).
- **Unlocks:** depot, cottage, lumber camp, quarry and farm at the start,
  with track, stations, trains and roads; then harbour, fishery, iron
  mine, smelter, coal mine and steelworks (see section 9). A producer out of the depot's reach is never a
  dead end: a road, a station or a second depot fixes it.
- **Counted goals start from zero.** *The iron horse*, *A road inland*,
  *Reach farther* and *Set sail* count what happens after the goal came up,
  not before.
- **A good start is guaranteed.** The home depot's carts always reach a
  site for a lumber camp and one for a farm over the real land, so the first
  wood and food come in without a railway or road.
- **Stations feed what they serve.** A consumer in a station's cart reach
  may draw on everything on that platform; a storehouse gives only what is
  beyond what its own buildings want. A station asks trains for what a
  consumer in its reach wants unless a storehouse serving that consumer has
  the good to spare (a harbour that ships no wood does not look after the
  smelter beside it).
- **Works step over level crossings.** Track laid across a road is built
  with the crossing and the next tile as one step, so it is never cancelled
  at the crossing.
- **A good loaded in both directions comes straight back.** The ship
  unloads it at the far harbour and loads it again for the way home, so the
  far island keeps none. The manifest editor labels each direction by island
  ("Home island → Iron island"), warns when a good is switched on both ways
  and offers a one-tap fix that keeps it on the way it was last switched on
  (or out of the island holding more of it); the goal card raises the same
  hitch when the far island is waiting for that good.
- **Ships load only from their harbour; trains and carts bring them their
  cargo.** A harbour counts as a consumer, at any station whose carts reach
  it, of every good its ship's manifest loads there, and trains keep one
  hold load of each in the harbour, drawn from stations with a storehouse in
  reach. The harbour keeps that hold load for the ship and gives what is
  beyond it to buildings its carts serve (a smelter beside the harbour gets
  the wood). Without this, goods in the depot could never reach the ship and
  the iron island could not be settled.
- **Saves.** Saves are format version 5. A version 4 save gains the land's
  stock with every tile full. A version 3 save (station
  buildings and free track) is converted: the land gains heights and
  waterways for its seed, old track is refunded at what it
  costs now, old stations and trains in full with their goods, workers on
  the move stand idle, and the milestone maps onto the new chain (a player
  who had reached the sea keeps the harbour goal and after; anyone earlier
  starts the chain again). If its buildings stand where the new land would
  put a river, or leave no room for a loop of track, the save is refused as
  too old to convert.

## 14. Voice

Every player-facing word lives in the text catalogue (`src/interface/text`)
and speaks with one voice. The advice comes from **the guide**, the
company surveyor, for now named Miss Ada Brasswick (her name is defined
once, in `guideText.ts`). She is warm, quick-witted and a little teasing;
confident and precise about figures (she carries a pocket watch and a
survey case); never bossy, never condescending. A British turn of phrase,
no modern slang: "Track eats stone, I'm afraid", "A railway without a
train is a very long bench", "I am timing them". Labels, toasts and
refusals keep the same warm company register without her "I".

Her portrait speaks with her: on the goal card, beside each "How to fix
it" box, on the celebration card and in the first-run welcome. Her face
follows what she says: a knowing smirk for a step or a wait, a thoughtful
look for a hitch, a laugh when a goal is reached.

- The instruction always comes first and plainly: what to do, or what is
  wrong. Humour rides along; it never replaces the information. She
  suggests rather than orders ("would keep the planks coming", "I think"),
  but always says something true the player can act on.
- Short sentences. One or two per message; no walls of text.
- Name the place and the thing ("Build a station near the depot"), with the
  numbers the rules use (reach in tiles, amounts still needed).
- Few exclamation marks. Never blame the player; a mistake is a hitch, and
  demolishing refunds everything.
