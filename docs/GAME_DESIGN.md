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
4. **Readable on a phone.** Landscape, large touch targets, one clear goal on
   screen at a time.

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

1. *First timber* — store 20 wood in the depot.
2. *A roof and a meal* — house 12 workers and keep them fed.
3. *Iron horse* — complete a train line carrying cargo.
4. *Set sail* — build a harbour and open a sea route to the iron island.
5. *Foothold* — operate an iron mine on the iron island.
6. *First pour* — store 20 iron. Completes the slice and teases airships.

One milestone is shown at a time, with a progress indicator.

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
- **Cottages** fill with their residents as soon as they are built.
- **Workers stay on their home island.** Ships carry goods, not people.
- **Demolition** refunds the full cost plus the building's stored goods into
  the island's other storehouses (what does not fit is lost). An island
  always keeps one storehouse. A station on a line or a harbour on a route
  must have the line or route removed first.
- **Extending a line:** dragging from the first or last stop of a line to a
  station on no line extends that line; any other drag creates a new line.
- **Unlocks:** depot, cottage, lumber camp and farm at the start; then
  quarry, station, harbour, iron mine and smelter, one per milestone.
  *First timber* counts wood delivered to storehouses, not the starting stock.
  *A roof and a meal* asks for three cottages, because the two that staff
  the first lumber camp and farm would already meet a smaller goal.
- **A good start is guaranteed.** The home island always has forest and
  fertile soil within the home depot's reach, so the first wood and food
  reach the depot without a railway.
- **Ships load only from their harbour; trains bring them their cargo.** A
  harbour counts as a consumer, at any station serving it, of every good its
  ship's manifest loads there, and trains keep one hold load of each in the
  harbour, drawn from storehouses on the line. Without this, goods in the
  depot could never reach the ship and the iron island could not be settled.
