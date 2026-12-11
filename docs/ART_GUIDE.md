# Cogwake — Art Guide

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
- A locomotive or wagon is about 0.8 long and rides with its origin on the
  rail top at its centre. A steamship is about 1.6 long with its origin at the
  waterline.
- `isActive` is true while a building is producing, a vehicle is moving, or a
  worker is walking.
- Meshes set `castShadow` and `receiveShadow`. Keep each model to a handful of
  draw calls: merge static parts into one geometry with vertex colours.
- Scenery that appears in hundreds (trees, rocks, ore outcrops, crop rows) is
  exported as a single merged geometry plus material, so the world can draw it
  with instancing.
- Shared colours and materials live in `src/presentation/models/materials.ts`.

## Interface icons

`public/art/icons/` (`viewBox="0 0 48 48"`, front-on SVG): `wood.svg`,
`stone.svg`, `food.svg`, `iron-ore.svg`, `iron.svg`, `worker.svg`. The
interface uses cream paper panels with brass trim and warm dark text.
