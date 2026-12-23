# Loopwright Isles — Architecture

## Technology

- **TypeScript** (strict), **Vite**, **Three.js** (WebGL) for 3D rendering.
- **Vitest** for unit tests of the simulation.
- **Playwright** (pre-installed in the development container) for smoke tests.
- Packaging, added later: **Capacitor** for iOS and Android, **Tauri** for desktop.

## The one rule

**The simulation knows nothing about how it is drawn.**
Code under `src/simulation` and `src/game-data` must not import Three.js, touch
the DOM, read the clock or call `Math.random`. It is deterministic: the same
seed and the same commands always give the same world.

## Layout

```
src/
  game-data/       Declarative definitions and balance numbers. No logic.
                   resources, terrain, terrain heights, buildings, railway,
                   roads, vehicles, milestones, settlement, world generation.
  simulation/      Pure, deterministic game rules.
    world/         Tile grid, islands, seeded world generation and its
                   guarantees (retried with derived seeds until met).
    terrain/       Height field, rivers and inlets, cheapest tile paths.
    economy/       Storage, production, construction sites, the cart system.
    population/    Workers, housing, settlers, food, job assignment, building
                   crews, commuting and journey planning.
    loopRailway/   One railway per island, all one-way circuits (see
                   docs/LOOP_RAILWAY.md): circuit routing and plans, laying
                   and taking up track, stations and their platform lots,
                   train purchase and refits, the dispatcher that routes
                   trains by supply and demand, movement, safety, figures,
                   and converting old saves' railways.
    railway/       Track rules shared with the loop railway: the ground,
                   tile steps, curves, bridges, the route grid, the loop
                   survey world generation guarantees, train physics.
    trains/        The loop railway each tick: goods onto and off
                   platforms, commuters boarding and alighting, which
                   stations a train serves.
    roads/         Roads, the travel grid (walking and cart times), cart
                   reach, who serves whom, cart jobs and movement.
    travel/        Station demand and the transport places workers and
                   goods travel between.
    works/         Track, roads and stations built piece by piece; refunds
                   on cancel.
    shipping/      Sea routes, manifests, ships.
    progression/   Goals in chapters, the chain each world plays, unlocks.
    commands/      Every player action, as a validated command, each with a
                   pure plan or preview and typed refusals.
    GameState.ts   The whole world as plain serialisable data.
    Simulation.ts  Owns a GameState; advances it one fixed tick at a time.
    naturalResources/  The land's stock: harvesting each batch from the
                   tiles in a producer's reach, regrowth, harvest pace and
                   the outlook the inspector shows.
    saving/        GameState <-> JSON (format 7), and conversion of
                   version 3 to 6 saves (version 5 railways are laid
                   out again as circuits).
  session/         One running game: the simulation driver, speed and pause,
                   autosave, and the player's current interaction mode.
                   Shared by presentation and interface; knows neither.
  presentation/    Three.js. Reads GameState, draws it, never changes it.
    world/         Terrain mesh, water, scenery, lighting, sky, quality tiers.
    models/        Buildings, vehicles, people and scenery as 3D models.
    entities/      Keeps models in step with buildings, trains, ships, workers.
    camera/        Pan, zoom, rotate; picking what is under a tap.
  interface/       HUD as HTML/CSS over the canvas: build menu, goal card,
                   inspection panel, route manifest editor.
    guidance/      The goal card's advice: pure functions of GameState that
                   say the next step, or what is stuck and its fix.
    text/          Every player-facing word (see "Voice" in GAME_DESIGN.md).
    guide/         The guide's portrait and which face she pulls for her advice.
  debug/           The debug window (overlays, state and movement tabs).
  main.ts
public/art/icons/  SVG icons for the interface. See docs/ART_GUIDE.md.
public/art/guide/  The guide's portraits, cut from her character sheet by
                   scripts/cutGuidePortraits.py.
tests/             Vitest tests mirroring src/simulation, plus whole games
                   played by following the goal card (tests/guidance) and
                   replayed command by command (tests/playthrough).
```

## Data flow

```
player input ──> interface / presentation ──> Command ──> Simulation
                                                              │ tick
                    presentation <── reads ── GameState <─────┘
```

- The presentation layer changes the world **only** by submitting commands
  (`placeBuilding`, `layCircuit`, `placeStation`, `buyTrain`, `layRoad`,
  `cancelWorks`, `createSeaRoute`, `demolishBuilding`, ...). A command either succeeds or returns a typed reason for
  refusal that the interface can show to the player.
- `Simulation.advance(elapsedSeconds)` runs whole fixed ticks (10 per second)
  and keeps the remainder. The presentation interpolates moving things
  between ticks for smooth motion.
- `GameState` is plain data (no classes, no functions, no cycles; entities
  refer to each other by id) so that saving is `JSON.stringify`.
- Each simulation system is a function `(state, gameData) => void` run in a
  fixed, documented order by `Simulation`.

## Code style

The code must be human readable, understandable and self-documenting.

- Names say what things are in the language of the game: `cottage`,
  `catchmentRadius`, `seaRoute`. No abbreviations, no single-letter names
  outside tiny loops and coordinates.
- Small functions that do one thing, named for what they do. Prefer a
  well-named function over a comment explaining a block.
- Comments explain *why* — a rule of the game or a non-obvious decision — never
  restate the code. Each file starts with a short comment saying what it is for.
- No magic numbers: balance values live in `src/game-data` with units in the
  name (`shiftLengthSeconds`, `walkingRangeSeconds`).
- Types over strings: resource, building and terrain kinds are union types.
- No `any`. No non-null `!` unless a comment says why it is safe.
- One concept per file; files rarely over ~200 lines.
- Every simulation rule in GAME_DESIGN.md has a unit test named after the rule.

## 3D convention

- One tile is one world unit. Y is up. Tile `(column, row)` has its centre at
  world `x = column`, `z = row`.
- Height is part of the rules: `GameState.heights` holds a whole height
  level per tile, which track gradients, train speed and walking times use.
  The presentation draws the same levels, smoothed into rolling ground, and
  exposes the result as one function, `groundHeightAt(x, z)`, that
  everything drawn on land uses. Sea level is `y = 0`.
- Models face `+Z` (a vehicle's front, a building's door) and stand with their
  origin on the ground at the centre of their tile. See docs/ART_GUIDE.md.
