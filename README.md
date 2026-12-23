# Loopwright Isles

A casual steampunk transport game for iOS, Android and desktop browsers.
Run a small railway company on a brass-and-steam island: gather resources,
house and feed your workers, and lay trains and sea routes to carry goods
where they are needed. No money, no timer — a mistake only slows you down.

The world is drawn in 3D with Three.js; the interface over it is plain HTML,
CSS and TypeScript. It plays with touch on a phone (landscape first), on a
tablet in either orientation, or with a mouse on a desktop.

## Running

Requires Node.js 20 or later.

```sh
npm install
npm run dev          # start the development server, then open the printed URL
npm test             # run the simulation unit tests (Vitest)
npm run typecheck    # check the TypeScript without building
npm run build        # typecheck and build the game into dist/
npm run smoke        # boot the game in headless Chromium, open the build menu,
                     # place a building; fails on any console error
npm run screenshots  # photograph every interface panel at phone (844×390 and
                     # 390×844), tablet (1366×1024 and 1024×1366) and desktop
                     # (1440×900) size into docs/screenshots/interface/
```

`smoke` and `screenshots` start their own development server and use the
Playwright Chromium already installed on the machine; they install nothing.

### Address options

| Address            | What it opens                                                        |
| ------------------ | -------------------------------------------------------------------- |
| `/`                | Continues the autosave, or starts a new world from a random seed.    |
| `/?seed=1234`      | The world generated from seed 1234 (the autosave if it is that one). |
| `/?preview=fresh`  | Development only: a new world with the first milestone under way.   |
| `/?preview=established` | Development only: a world with railways, a sea route and the iron island settled. |
| `/?scenario=showcase` | Development only: the 3D showcase world (one of everything) under the interface. |
| `/world-preview.html` | Development only: the 3D world on its own, with quality and mode buttons. |
| `/?debug=1`        | Switches the debug mode on (remembered until switched off); `?debug=0` forgets it. |

In development builds `window.cogwakeDevelopment` offers hooks that put the
interface into each of its states; the screenshot script uses them. None of
this is in the production build.

## Debug mode

A window onto the game's internals, for finding out why something is not
working: goods not reaching a harbour, a ship carrying goods back, a quarry
nobody collects from. It is part of every build, including the published
one, but its code (`src/debug/`) is downloaded only when it is switched on.

**Switching it on**

- add `?debug=1` to the address (it stays on, even without the parameter,
  until it is switched off);
- the game menu: **Switch debug mode on** (and **off**);
- on a keyboard, the backquote key `` ` `` (afterwards it shows and hides the window);
- on a touch screen, tap with four fingers at once, or hold a finger on the
  island name (top left) for two seconds.

While it is on, a small **DEBUG** chip on the left edge shows the frame rate
(and **MODIFIED** once a cheat has been used); tap it to show or hide the
window. **Off** in the window's title bar switches the debug mode off.

**The window.** On a desktop it floats: drag the title bar to move it and the
bottom-right corner to resize it. On a tablet or phone it is a sheet docked to
the right (landscape) or bottom (portrait). **Dock** cycles floating, left,
right and bottom; drag a sheet's inner edge to resize it; **Shrink** collapses
it to its title bar; **Fade** makes it see-through so the map shows behind.
Taps on the window never reach the map. Tapping a row in any table selects
that worker, building, train or ship in the game and moves the camera to it.
Narrow windows show table rows as cards.

**Tabs**

| Tab | What it shows |
| --- | --- |
| Performance | Frames per second, frame time (average and worst) with a rolling graph, ticks per second and simulation time per tick, script time per frame, draw calls, triangles, the quality tier, device pixel ratio, canvas and viewport size, the JavaScript heap (Chrome only), counts of buildings, sites, workers, train lines, ships and track tiles, and what the debug mode itself costs. |
| Population | Per island: spare beds, work waiting for hands, progress to the next settler and what holds settlers back. Every worker (filter by island and state: jobless, hungry, builders, travelling, …): home, workplace (or why they have none), activity, the journey leg under way, time left on shift or rest, fed or hungry. Every workplace and construction site: posts filled, who is assigned, who is on site, why posts are empty, construction rate. |
| Buildings | Every building (filter by island, or stalled, sites, producers, storehouses, stations, cottages): storage against capacity, production progress and cycles, stall reason, which storehouses and stations serve it, construction progress and builders. |
| Logistics | Every train line: position, direction, state (moving, loading and when it leaves), cargo aboard with each load's destination, passengers, and what it will load at its next departure. Every sea route: position, state, hold, manifests both ways, and warnings (goods left aboard because the harbour was full, so they sail back; a resource shipped both ways). Every station: lines, where trains put goods down, the platform, the stock kept back for local consumers against their target, and what the next train in each direction would load. Every storehouse: contents, the stations that reach it, what ships load there. "Would load" is worked out by running the simulation's own loading rule on a copy of the world. |
| Movements | Per island and resource over the last minute of game time: produced, consumed (production inputs, meals, construction), shipped in and shipped out, with a warning where a resource is both shipped in and out (goods going round in a loop). Below, the movement log: every change in where goods are, newest first, with game time, kind, amount, from and to; filter by resource, island and kind; pause, clear, copy as text. |
| State & tools | Seed, tick, game time, save format version, milestones and measured progress, whether the session is debug-modified. Pause, step one tick, step ten seconds, speeds 1×–3× and testing speeds 5×, 10×, 20× (marked "test"). Map overlays: storehouse and station catchments, worker journeys, building ids, stalled producers. Save now, copy the save as text, continue from a pasted save, download or copy a diagnostic report (state summary, recent movement log, last-minute totals, performance, browser and screen, debug changes, optionally the whole save) to send to the developers. Cheats for testing only: add goods to a storehouse, complete all construction, complete the current milestone, add settlers; any cheat marks the session as debug-modified in the report. |

**How the movement log is worked out.** Nothing in the simulation reports
movements. After every tick (and around every command and cheat) the debug
mode takes a cheap snapshot of every building's storage, each train's cargo
per destination and each ship's hold, and compares it with the previous one
(`describeMovementsBetween` in `src/debug/movements/`). A finished production
cycle is "produced", a started one "consumed", a cottage whose fed time jumped
"eaten". The remaining decreases and increases of each resource on each island
are paired into "from → to" movements where that is unambiguous: equal amounts
one to one, then one source shared out among several destinations or several
sources into one destination. A decrease while a construction site appeared is
its payment; an increase while a building disappeared is its refund. Its limits:
only net changes are seen, so goods entering and leaving the same place within
one tick cancel out; when several places lose and several gain the same
resource in one tick and the amounts do not match up, those are logged as
"moved" with the other end unknown; and when the frame rate is very low or at
testing speeds a comparison can span more than one tick.

Screenshots: `docs/screenshots/debug/`.

## Where things are

- `docs/GAME_DESIGN.md` — what the game is and its rules.
- `docs/ARCHITECTURE.md` — how the code is organised, and the code style rules.
- `docs/ART_GUIDE.md` — how the SVG artwork in `public/art/` is made.
- `docs/screenshots/` — screenshots of the interface, the 3D world and its models.
- `src/game-data/` — definitions and balance numbers.
- `src/simulation/` — the deterministic game rules; start at `Simulation.ts`
  and `GameState.ts`. Others import it only through `src/simulation/index.ts`.
- `src/session/` — one game being played: the simulation's clock, speed,
  commands, autosave, what the player is doing (`InteractionState`) and preferences.
- `src/presentation/` — the 3D world view (`createWorldView`), which draws the
  world, turns taps into commands and drives the session's clock.
- `src/interface/` — the panels over the world: storage bar, the goal card,
  build menu, inspection panel, toasts and dialogs. `guidance/` works out the
  goal card's advice (the next step, or what is stuck and how to fix it).
  Every word it shows is in `src/interface/text/`.
- `src/debug/` — the debug mode (see above). `debugSwitch.ts` is the only part
  in the main bundle; new systems add their own sections in `tabs/tabCatalogue.ts`,
  and read the state through `state/stateAccess.ts`.
- `src/main.ts` — boots the session, the world view and the interface.
- `scripts/` — the browser smoke test and the screenshot script.
- `tests/` — unit tests for the simulation; `tests/guidance/` plays the first
  chapter headlessly with a player who does only what the goal card says, from
  several wrong starts, and prints how long each goal took;
  `tests/playthrough/` replays such a game and checks it comes out the same.
