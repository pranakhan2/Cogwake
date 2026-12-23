# Loopwright Isles — Art Guide

The world is real-time 3D. Models are built in code under
`src/presentation/models/` and can later be replaced, one at a time, by
artist-made glTF files behind the same functions.

## Look

- Stylised low-poly with natural, soft lighting. Chunky, slightly exaggerated
  proportions that read from a high camera on a phone; no hard black outlines.
- Flat-shaded facets and bevelled edges catch the light; colour comes from
  materials and vertex colours, not image textures.
- Steampunk motifs: chimneys with drifting steam, turning gears and winding
  wheels, pipes, rivets, boilers, porthole windows that glow like gaslight.
- Brass and copper are gently metallic; iron is dark and rough; patina teal
  is the accent colour. Nature is soft and a little desaturated so the
  machinery stands out.

## Palette

| Name | Hex | Use |
|---|---|---|
| Brass | `#c8a04a` | Trim, gears, fittings |
| Brass light | `#e6c878` | Highlights |
| Copper | `#b5653a` | Roofs, boilers, pipes |
| Copper dark | `#7d3f22` | Shaded copper |
| Patina teal | `#4fa39a` | Aged copper accents, domes |
| Iron | `#4a4f57` | Machinery, rails |
| Iron dark | `#2e3238` | Shaded iron |
| Timber | `#8a5a34` | Wooden walls, sleepers |
| Cream | `#f1e4c6` | Plaster walls, interface panels |
| Gaslight | `#ffd27a` | Window glow (emissive) |
| Sea deep | `#1f5f6b` | Deep water |
| Sea light | `#3f8f95` | Shallows |
| Grass | `#7fa35a` | Grass |
| Forest | `#3f6b3c` | Foliage |
| Rock | `#8c8679` | Rock, stone |
| Soil | `#9a7446` | Fertile soil |
| Sand | `#e3cf9b` | Shore |
| Ore rust | `#a34a2c` | Iron ore |
| Coal black | `#25262b` | Coal in outcrops, heaps, hoppers and carts |
| Fish silver | `#9fb7bd` | Fish on racks, in nets, in carts and in the sea |

## Model contract

Every model comes from a function in `src/presentation/models/index.ts`:

```ts
interface GameModel {
  /** Add this to the scene. Its origin is on the ground at the tile centre. */
  readonly object: THREE.Object3D;
  /** Moves the model's own parts: smoke, wheels, gears, glow. */
  advanceAnimation(deltaSeconds: number, isActive: boolean): void;
  /** Frees geometries and materials the model owns. */
  dispose(): void;
}
```

- Units: one tile is 1 unit; Y is up; the front faces `+Z`.
- A building fits a footprint of 0.9 × 0.9 units. Typical heights: cottage 0.7,
  depot 0.9, smelter chimney 1.6. A worker is 0.15 tall, true to scale beside a cottage door.
- A shore building may reach past its tile over the water in front: the
  fishery's jetty and derrick end about half a tile out, where the sea begins.
- The two mines read apart at a glance: the iron mine is a timbered mouth in
  a hillside, the coal mine a tall headframe with a brass winding wheel, a
  brick stack and a covered chute down to its hopper.
- The steelworks is a brick hall under a steel-blue roof (`steelBlue`) with twin
  iron stacks; before it a round converter tilts on its stand, glowing at the
  mouth and throwing sparks while at work, beside a stack of beams.
- A steel locomotive is the ordinary one with a steel-blue boiler for copper.
- The coal island wears thin olive scrub (`#8f8a68`) with slate-dark ground
  (`#3d3c40`) and black outcrops over the seams, and few bushes or trees, so
  it looks unlike the green home island from far out.
- The clay shoals are marsh (`#76875a`) with darker pools (`#4c6a63`), tall
  reed beds in drifts, and warm clay beds (`#b9805a`, wet `#8d5a40`) with low,
  soft lumps; the land hardly rises, so the reeds are its skyline.
- The clay pit is a wet hollow banked with clay, a brass bucket wheel with
  copper buckets turning through it on a timber trestle, a small copper boiler
  and an open drying shed with a teal tin roof.
- The copper island is rust-red rock with verdigris washing over it, thickest
  on the lodes, where red outcrops are crusted green; it has few trees, so it
  is the one red and green island from far out.
- The copper mine is a tall, narrow stone engine house under a verdigris roof
  with a brick stack; a copper beam nods out of its gable and works the pump
  rod in the shaft before it, beside a chute and a heap of green ore.
- The sky island is a flat-topped mesa: banded rock faces straight down to the
  sea with no sand at their foot, and on top a pale green heath with mauve
  drifts of heather. Nothing grows or lies on the cliff faces.
- Aether is the one good that looks lit from within: pale blue crystals, violet
  at the root, in sprays of five on a violet-stained ground. Keep that blue
  and violet for aether alone.
- The crystal mine is a small round stone hut under a teal dome banded in
  brass, beside a timber tripod whose red wheel lifts a basket out of a crown
  of tall crystals; trays of crystal packed in straw wait by the door.
- The brickworks is a domed brick kiln banded in iron, fire holes glowing round
  its foot, under the tallest chimney on the island; clay blocks dry in a
  teal-roofed shed and finished bricks wait on pallets in front.
- The townhouse stands three brick floors high on a cottage's plot: cream bands,
  arched gaslit windows, a blue door, a slate roof, two chimneys and the
  cottage's brass cog, so a rebuilt home still looks like the same family's.
- The brassworks is a brick melting house under a vaulted brass roof, a brass
  cog turning over its glowing door and one banded copper stack beside it; a
  crucible tips over the moulds in the yard, by crossed layers of new bars.
- The clock tower is the tallest thing in town: brick with stone corners, a
  gaslit dial on every side with hands that tick, a pendulum swinging in a
  brass-framed slit, a bell in the open belfry and a four-sided brass spire.
  With an aether lamp a crystal hangs over the bell, the dials turn pale blue,
  and a soft halo swells and sinks slowly round the belfry, by day as by night.
- The airship dock is a brick goods shed under a planked deck on braced steel
  legs, with brass rails, corner lamps and a windsock kept below the deck, so
  nothing touches an airship swinging round over it.
- The airship is a cream envelope with teal ends in a cage of brass ribs, four
  red fins, and a timber gondola slung beneath with a slow three-bladed
  propeller on each side. About 2 long, with its origin at the keel; it
  cruises over the highest hill and casts its shadow on what it passes. With
  aether to burn it carries a lit crystal at the nose and one on its crown.
- A locomotive or wagon is about 0.8 long and rides with its origin on the
  rail top at its centre. A steamship is about 1.6 long with its origin at the
  waterline.
- `isActive` is true while a building is producing, a vehicle is moving, or a
  worker is walking.
- Meshes set `castShadow` and `receiveShadow`. Keep each model to a handful of
  draw calls: merge static parts into one geometry with vertex colours.
- Scenery that appears in hundreds (trees, rocks, ore and coal outcrops, crop rows) is
  exported as a single merged geometry plus material, so the world can draw it
  with instancing.
- Shared colours and materials live in `src/presentation/models/materials.ts`.

## Interface icons

`public/art/icons/` (`viewBox="0 0 48 48"`, front-on SVG): `wood.svg`,
`stone.svg`, `food.svg`, `fish.svg`, `iron-ore.svg`, `iron.svg`, `worker.svg`. The
interface uses cream paper panels with brass trim and warm dark text.

## The guide

The guide (the company surveyor who gives the advice; see "Voice" in
GAME_DESIGN.md) is drawn on her character sheet,
`docs/art-reference/guide-character-sheet.png`: a full-length pose,
turnarounds, three expression busts and details. Her portraits are cut from
it by `scripts/cutGuidePortraits.py` (crop boxes documented in the script;
re-run it when new art arrives) into `public/art/guide/`:

| File | Use |
|---|---|
| `smirk.webp` | Her default: a step to take, or a wait |
| `thinking.webp` | A hitch to fix, or something stuck; every "How to fix it" box |
| `laugh.webp` | A goal just reached, or every goal done |
| `full-figure.webp` | Her first-run welcome |

- The busts keep the sheet's own size (about 230 × 300 px, around 20 kB):
  enough for the goal card's bust at 2× on an iPad. The full figure is
  900 px tall (about 70 kB). The paper is removed by a flood fill from the
  edge of each crop, so the cream blouse stays; the sheet's sharpening
  halo is treated as paper, and the painted floor shadow becomes a
  see-through one.
- On the goal card her bust stands at the card's right edge, leaning over
  its border, and lets taps through to the map. On a landscape phone (and
  narrow portrait screens) she shrinks to a round likeness inside the card,
  centred on her face. Beside "How to fix it" boxes she is always that
  round likeness. Expressions cross-fade; she breathes slowly and bobs when
  she starts on new advice, and keeps still for reduced motion.
- Portraits load lazily and carry alt text naming her and her expression.

Her colours are accents wherever she speaks (her name, the fix boxes, her
welcome card), never a restyle of the whole interface:

| Name | Hex | Use |
|---|---|---|
| Guide burgundy | `#753135` | Her name, her welcome's title and top rule, fix box border |
| Guide gold | `#cb8a43` | Goal card border, round likeness rim |

The sheet's other swatches (dark brown `#532f2a`, mid brown `#7f4a3a`, brass ochre `#ab6939`,
cream `#efd2bb`, grey-green `#777567`) sit close to the existing palette.

## Credits

| Asset | Credit | Where |
|---|---|---|
| Loopwright Isles | A Desert Stardust Studios game by Greg Carrasco and Lucas Lucero | Shown on the main menu and in Settings, from `src/interface/frontEnd/credits.ts` |
| Studio logo | Desert Stardust Studios | `docs/art-reference/desert-stardust-studios-logo.png`, exported to `public/art/studio/` by `scripts/exportStudioLogo.py` |
| Title music, "Gilded Switchyard" | Music by Greg Carrasco and Lucas Lucero, Desert Stardust Studios | `public/audio/menu-theme.mp3`; title and file slot in `src/interface/frontEnd/music/menuTheme.ts`, names in `src/interface/frontEnd/credits.ts` |
