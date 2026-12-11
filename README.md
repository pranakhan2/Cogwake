# Cogwake

A casual steampunk transport game for iOS, Android and desktop. Run a small
railway company on a brass-and-steam island: gather resources, house and
feed your workers, and lay trains and sea routes to carry goods where they
are needed. No money, no timer — a mistake only slows you down.

## Running

Requires Node.js 20 or later.

```sh
npm install
npm run dev        # start the development server, then open the printed URL
npm test           # run the simulation unit tests (Vitest)
npm run typecheck  # check the TypeScript without building
npm run build      # typecheck and build the game into dist/
```

## Where things are

- `docs/GAME_DESIGN.md` — what the game is and its rules.
- `docs/ARCHITECTURE.md` — how the code is organised, and the code style rules.
- `docs/ART_GUIDE.md` — how the SVG artwork in `public/art/` is made.
- `src/game-data/` — definitions and balance numbers.
- `src/simulation/` — the deterministic game rules; start at `Simulation.ts`
  and `GameState.ts`.
- `tests/` — unit tests for the simulation.
