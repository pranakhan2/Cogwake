# Cogwake — Game Design

*Working title. A casual steampunk transport game for iOS, Android and desktop.*

## 1. Pitch

You run a small railway company on an island in a brass-and-steam ocean world.
You gather basic resources, house and feed the workers who produce them, and
build trains, ships and (later) airships to carry goods and people to where
they are needed. Each new island offers resources the last one lacked.

The tone is relaxed. There is no money, no bankruptcy and no timer. A mistake
only slows you down.

## 2. Design pillars

1. **Transport is the game.** A resource is only useful where it physically is.
   Buildings are paid for with resources stored on the same island.
2. **Two taps to a railway.** Drag from one station to another and the track
   routes itself. No signals, no tile-by-tile laying.
3. **You can see it working.** Every worker, wagon load and ship is visible.
   When something is stuck, the player can see where.
4. **Readable on a phone or tablet.** Large touch targets, one clear goal on
   screen at a time. Phones are landscape-first; tablets work in both
   orientations (in portrait the goal card sits under the top bar and panels
   rise from the bottom).

## 3. Core loop

1. Place a producer on its terrain (lumber camp on forest, quarry on rock).
2. Give it workers: build cottages, and keep them fed.
3. Connect it: place stations, drag between them to lay a line.
4. Goods flow to the island's depot; spend them on the next building.
5. Reach a milestone; unlock a new building, vehicle or island.

## 4. World

- A tile grid, mostly ocean, with islands. The rules live on the grid; the
  world is drawn in full 3D with rolling terrain, so the grid is not visible
  except while building.
- Terrain: ocean, shore, grass, forest, rock, fertile soil, iron ore deposit.
- The vertical slice has two islands, generated from a seed:
  - **Home island** — forest, rock and fertile soil. No iron.
  - **Iron island** — iron ore deposits, some rock, little forest, no fertile soil.

## 5. Resources (vertical slice)

| Resource | Made by | From | Used for |
|---|---|---|---|
| Wood | Lumber camp (on/next to forest) | — | Construction, smelter fuel |
| Stone | Quarry (on/next to rock) | — | Construction |
| Food | Farm (on fertile soil) | — | Feeding workers |
| Iron ore | Iron mine (on ore deposit) | — | Smelting |
| Iron | Smelter | Iron ore + wood | Construction, final milestone |

Later versions extend the tree: coal, steel, brass, glass, machine parts.

## 6. Buildings (vertical slice)

| Building | Role |
|---|---|
| Depot | Island storehouse. Its contents pay for construction on that island. Home island starts with one, pre-stocked. |
| Harbour | Coastal storehouse and ship dock. Also counts as island storage. |
| Station | Train stop. Serves every building within its catchment radius. |
| Cottage | Houses workers. Consumes food. |
| Lumber camp, Quarry, Farm, Iron mine | Producers. Need workers present to produce. |
| Smelter | Converts iron ore and wood into iron. Needs workers. |

**Island storage rule:** the resources available for construction on an island
are the combined contents of that island's depots and harbours.

**Construction takes time and people.** Placing a building pays its cost and
puts up scaffolding; the building is raised by the island's people and
provides nothing (no storage, homes, work, food, catchment or service) until
it is finished. A cottage goes up in roughly 20–30 seconds with a crew, a
harbour, iron mine or smelter in about a minute. The rules are in section 13.

## 7. Workers

- Each cottage houses a fixed number of workers. Each worker is a visible
  person with one home and, once assigned, one workplace.
- Unemployed workers are assigned automatically to the nearest reachable
  workplace with a vacancy.
- A worker's day: travel to work, work a shift, travel home, rest.
- Travel: walk if the workplace is within walking distance; otherwise walk to a
  station, ride the train, walk from the destination station. If no route
  exists the worker cannot take that job.
- A building produces only while workers are on site, at a rate proportional
  to how many of its posts are filled.
- **Food** is a pooled need per cottage: cottages draw food from a depot,
  harbour or station within reach. Fed workers work at full speed; hungry
  workers work at half speed. Nobody starves or leaves.
- **Builders.** A worker with no job who can reach a construction site
  joins its crew and builds it, keeping the same daily rhythm, travel and
  food rules as any job; when the building is finished the crew take up its
  posts first and the rest are free again. Workers with a job are never
  pulled off it to build.
- **Settlers.** A finished cottage starts empty. Settlers arrive one at a
  time on an island that has a spare bed, food within reach of it and work
  to do (free posts or building sites), sooner when the people already there
  are well fed. They come ashore at the harbour, or at the depot on an
  island without one, and walk to their new home.
- **Pace.** Workers stroll: about 0.4 tiles a second, so passing a building
  takes a couple of seconds and a full 8-tile walk about 20 seconds. A train
  is roughly ten times faster, which is why a workplace beyond a short walk
  is worth a station at each end. Shifts are long (150 s) and rests unhurried
  (40 s), so a worker spends most of the day at work even with a walk.

## 8. Transport

### Trains
- The player places stations, then drags from one station to another. The
  track is routed automatically over land. This creates a **line** with one
  train that shuttles between its stops. A line can be extended to more stops.
- Trains carry cargo and passengers together.
- Cargo is automatic:
  - Producer output waits at the serving station and is carried towards any
    stop on the line that accepts it (a consumer that needs it, or a storehouse).
  - Consumer inputs (smelter fuel, cottage food) are drawn from storehouses on
    the line and carried to the stop that serves the consumer.

### Ships
- Drag from one harbour to another to create a **sea route** with one ship.
- Ships are slow and carry a lot.
- The player chooses the cargo manifest for each direction (for example:
  outbound food and wood, return iron ore). This is a deliberate decision.

### Airships (after the vertical slice)
- Unlock mid-game. Faster, smaller hold, dock at inland mooring towers, and
  reach islands with no harbour site.

## 9. Progression (vertical slice milestone chain)

The first minutes teach one thing at a time: make something, house and feed
the people who make it, connect by rail, then expand overseas.

| # | Goal | Asks for | Unlocks |
|---|---|---|---|
| 1 | *First timber* | 20 wood delivered to storehouses | Quarry |
| 2 | *A roof and a meal* | 24 meals eaten in cottages | — |
| 3 | *The iron horse* | 20 loads delivered by train | Harbour |
| 4 | *Set sail* | a sea route to the iron island | Iron mine |
| 5 | *A foothold* | an iron mine on the iron island completes a batch | Smelter |
| 6 | *The first pour* | 15 iron stored on one island | — (teases airships) |

Depot, cottage, lumber camp, farm **and station** are available from the
start, so a player whose first camp lands out of the depot's reach can
always fix it by rail. Counted goals (wood, meals, loads) count only what
happens while that goal is on screen, so none completes the moment the
previous one does. A competent player reaches the first pour in about
20–29 minutes of game time; a player who only follows the goal card in about
21–30, building time and settlers' arrival included.

One goal is shown at a time on the **goal card**: its title, one line about
it, a progress bar, what it unlocks, and the foreman's advice for the next
step. The advice is always something the player can do now or a plain
statement of what they are waiting for:

- **Next up** — a concrete step ("Build a station near the depot"). A tap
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
them, and marks the building the advice suggests as "Next step". A station
with no line offers "Lay track to …" for the nearest stations straight away,
and a producer that cannot deliver says how to fix it, with a button that
does. A scripted player who only obeys the goal card finishes the slice from
several deliberately wrong starts (tests/guidance).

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

- One-finger drag or left-drag on the map: pan. Pinch or mouse wheel: zoom.
- Two-finger twist or right-drag: rotate the view. The tilt eases flatter as
  the camera zooms in.
- Build menu: pick a building, tap a valid tile (valid tiles are highlighted
  on the ground).
- Tap a station, then "Lay track" and tap or drag to another station: lay a
  line. The same from harbour to harbour opens a sea route.
- Tap anything: an inspection panel shows what it has, needs and is waiting for.

## 12. Out of scope for the vertical slice

Airships, procedural archipelagos with more than two islands, sound and music,
save slots beyond a single autosave, localisation, monetisation, multiplayer.

## 13. Rules settled for the vertical slice

Decisions the sections above left open. Numbers live in `src/game-data`.

- **Harbours are shipped in.** A harbour may be paid for from any one
  island's storage (its own island first). That is how the player gets a
  foothold on the iron island, which starts with no storehouse. Every other
  building is paid from its own island's storage.
- **Depots and harbours serve a catchment like stations do**, so the first
  wood reaches the depot before there is a railway.
- **Placement:** one building per tile, never on track. "On or next to"
  means the tile or any of its eight neighbours. A harbour stands on shore
  with ocean along one of its four edges.
- **Construction.** Placing a building pays its full cost and opens a
  construction site holding the work it needs (`constructionWorkSeconds` per
  kind, in builder-seconds). Each second a site gains the work of the
  island's **company crew** plus that of each builder on site, at most
  `mostBuildersPerSite` of them, each at their work speed (half when hungry).
  Builders are jobless workers who join the nearest reachable site that has
  room; they are listed on the site, not given its posts, and keep the usual
  day. A site provides nothing at all. When it is finished its builders take
  its posts first and the rest are released. Demolishing a site refunds the
  full cost. A link (track, sea route) to a station or harbour still under
  scaffolding is refused until it is finished. The starting depot stands
  complete; saves from before construction load with every building complete.
- **Nothing is ever left unbuilt for want of people.** The company crew
  works on every site whether or not anyone helps: slowly (the standing
  crew) on an island where people live, briskly (the pioneer crew) on one
  where nobody lives yet. That covers the opening, before the first
  settlers, and the iron island, whose harbour and first buildings go up
  before anyone can live there.
- **Cottages start empty; settlers come.** On each island, settlers arrive
  one at a time (every `secondsBetweenSettlers`, down to
  `secondsBetweenSettlersWhenWellFed` as the share of fed residents rises)
  while it has a spare bed in a finished cottage, food within reach of that
  bed (in its pantry or a stocked depot, harbour or station a walk away), and
  more work than jobless hands (free posts plus room on building sites).
  With no food in reach of a spare bed nobody comes, with one exception so a
  starving or empty island can always recover: on an island where nobody
  lives, settlers come for a farm's free posts even with no food. They land
  at a finished harbour, or else at a storehouse, and walk home; they are
  ready for work on arrival. Arrivals are counted in whole settlers, so the
  rule is deterministic.
- **Workers stay on their home island.** Ships carry goods, not people.
- **Demolition** refunds the full cost plus the building's stored goods into
  the island's other storehouses (what does not fit is lost). An island
  always keeps one storehouse. A station on a line or a harbour on a route
  must have the line or route removed first.
- **Extending a line:** dragging from the first or last stop of a line to a
  station on no line extends that line; any other drag creates a new line.
- **Unlocks:** depot, cottage, lumber camp, farm and station at the start;
  then quarry, harbour, iron mine and smelter (see section 9). The station is
  available at once because the commonest first mistake, a producer out of the
  depot's reach, is otherwise a dead end.
- **Counted goals start from zero.** *First timber*, *A roof and a meal* and
  *The iron horse* count wood delivered, meals eaten and loads hauled since
  the goal came up, not before. *A roof and a meal* counts meals (one unit
  of food eaten by a cottage) rather than housed workers, so it always takes
  a few minutes of a farm feeding cottages, and every extra cottage speeds it
  up. A save from before this rule counts its current goal from when it is
  loaded.
- **A good start is guaranteed.** The home island always has forest and
  fertile soil within the home depot's reach, so the first wood and food
  reach the depot without a railway.
- **A good loaded in both directions comes straight back.** The ship
  unloads it at the far harbour and loads it again for the way home, so the
  far island keeps none. The manifest editor labels each direction by island
  ("Home island → Iron island"), warns when a good is switched on both ways
  and offers a one-tap fix that keeps it on the way it was last switched on
  (or out of the island holding more of it); the goal card raises the same
  hitch when the far island is waiting for that good.
- **Ships load only from their harbour; trains bring them their cargo.** A
  harbour counts as a consumer, at any station serving it, of every good its
  ship's manifest loads there, and trains keep one hold load of each in the
  harbour, drawn from storehouses on the line. Without this, goods in the
  depot could never reach the ship and the iron island could not be settled.

## 14. Voice

Every player-facing word lives in the text catalogue (`src/interface/text`)
and speaks with one voice: a friendly foreman, or a cheerful company
dispatch. Warm, a little playful, lightly steampunk ("The saws are
singing", "Trains are poor swimmers"), with a wink now and then.

- The instruction always comes first and plainly: what to do, or what is
  wrong. Humour rides along; it never replaces the information.
- Short sentences. One or two per message; no walls of text.
- Name the place and the thing ("Build a station near the depot"), with the
  numbers the rules use (reach in tiles, amounts still needed).
- Few exclamation marks. Never blame the player; a mistake is a hitch, and
  demolishing refunds everything.
