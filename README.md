# Cogwake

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

In development builds `window.cogwakeDevelopment` offers hooks that put the
interface into each of its states; the screenshot script uses them. None of
this is in the production build.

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
- `src/main.ts` — boots the session, the world view and the interface.
- `scripts/` — the browser smoke test and the screenshot script.
- `tests/` — unit tests for the simulation; `tests/playthrough/` plays the
  whole slice headlessly with a scripted player, and `tests/guidance/` with a
  player who does only what the goal card says, from several wrong starts.
