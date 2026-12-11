# Cogwake — Architecture

## Technology

- **TypeScript** (strict), **Vite**, **Phaser 3** for rendering and input.
- **Vitest** for unit tests of the simulation.
- **Playwright** (pre-installed in the development container) for smoke tests.
- Packaging, added later: **Capacitor** for iOS and Android, **Tauri** for desktop.

## The one rule

**The simulation knows nothing about how it is drawn.**
Code under `src/simulation` and `src/game-data` must not import Phaser, touch
the DOM, read the clock or call `Math.random`. It is deterministic: the same
seed and the same commands always give the same world.

## Layout

```
src/
  game-data/       Declarative definitions and balance numbers. No logic.
                   resources, terrain, buildings, vehicles, milestones.
  simulation/      Pure, deterministic game rules.
    world/         Tile grid, islands, seeded world generation.
    economy/       Storage, production, construction costs.
    population/    Workers, housing, food, job assignment, commuting.
    transport/     Stations, track routing, train lines, sea routes, cargo.
    progression/   Milestones.
    commands/      Every player action, as a validated command.
    GameState.ts   The whole world as plain serialisable data.
    Simulation.ts  Owns a GameState; advances it one fixed tick at a time.
    saving/        GameState <-> JSON.
  presentation/    Phaser scenes. Reads GameState, draws it, never changes it.
    isometric/     Tile <-> screen projection, depth sorting.
    ...
  interface/       HUD as HTML/CSS over the canvas: build menu, milestone
                   banner, inspection panel, route manifest editor.
  main.ts
public/art/        SVG artwork. See docs/ART_GUIDE.md.
tests/             Vitest unit tests mirroring src/simulation.
```

## Data flow

```
player input ──> interface / presentation ──> Command ──> Simulation
                                                              │ tick
                    presentation <── reads ── GameState <─────┘
```

- The presentation layer changes the world **only** by submitting commands
  (`placeBuilding`, `connectStations`, `createSeaRoute`, `setRouteManifest`,
  `demolish`, ...). A command either succeeds or returns a typed reason for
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
  name (`shiftLengthSeconds`, `walkingRangeTiles`).
- Types over strings: resource, building and terrain kinds are union types.
- No `any`. No non-null `!` unless a comment says why it is safe.
- One concept per file; files rarely over ~200 lines.
- Every simulation rule in GAME_DESIGN.md has a unit test named after the rule.

## Isometric convention

- Tile coordinates `(column, row)`; a tile is a 128×64 pixel diamond.
- Screen position of a tile's centre:
  `x = (column - row) * 64`, `y = (column + row) * 32`.
- Draw order: ascending `column + row`, so nearer things overlap farther ones.
