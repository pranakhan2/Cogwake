# Cogwake — Art Guide

All artwork is original SVG in `public/art/`, one file per asset.

## Style

- Steampunk, flat-shaded vector, isometric (2:1 dimetric).
- Light comes from the top left: left-facing walls are lighter than
  right-facing walls; roofs are lightest.
- Dark warm outline (`#2b1d14`), 2px, rounded joins.
- Motifs: rivets, gears, pipes, chimneys with steam puffs, pressure gauges,
  porthole windows with a gaslight glow.
- Must read clearly when shown at half size on a phone.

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
| Cream | `#f1e4c6` | Plaster walls, paper, interface panels |
| Gaslight | `#ffd27a` | Window glow |
| Sea deep | `#1f5f6b` | Ocean |
| Sea light | `#3f8f95` | Wave highlights, shallows |
| Grass | `#7fa35a` | Grass |
| Forest | `#3f6b3c` | Trees |
| Rock | `#8c8679` | Rock, stone |
| Soil | `#9a7446` | Fertile soil |
| Ore rust | `#a34a2c` | Iron ore flecks |
| Outline | `#2b1d14` | Outlines |

## Geometry

- A ground tile is a diamond 128 wide and 64 high.
- **Terrain tiles:** `viewBox="0 0 128 80"`. The diamond's top corner is at
  (64, 0), its bottom corner at (64, 64); the extra 16px below is the tile's
  visible side thickness.
- **Buildings (one tile):** `viewBox="0 0 128 160"`. The footprint diamond
  occupies the bottom of the image: its centre is at (64, 128).
- **Vehicles and people:** drawn for each facing they need. The anchor point
  (where the asset touches the ground or water) is the bottom centre.

## Asset list (vertical slice)

Terrain — `public/art/terrain/`:
`ocean.svg`, `shore.svg`, `grass.svg`, `forest.svg`, `rock.svg`,
`fertile-soil.svg`, `iron-ore-deposit.svg`

Buildings — `public/art/buildings/`:
`depot.svg`, `harbour.svg`, `station.svg`, `cottage.svg`, `lumber-camp.svg`,
`quarry.svg`, `farm.svg`, `iron-mine.svg`, `smelter.svg`

Track — `public/art/track/`:
`track-straight-column.svg`, `track-straight-row.svg`, and the four curves
`track-curve-north.svg`, `track-curve-east.svg`, `track-curve-south.svg`,
`track-curve-west.svg` (named for the diamond corner the curve bends around).
Same viewBox as terrain, transparent background.

Vehicles — `public/art/vehicles/`:
`locomotive-<facing>.svg` and `wagon-<facing>.svg` for the four isometric
facings `north-east`, `south-east`, `south-west`, `north-west`
(`viewBox="0 0 96 80"`); `steamship-<facing>.svg` for the same four facings
(`viewBox="0 0 160 128"`).

People — `public/art/people/`:
`worker.svg` (`viewBox="0 0 24 40"`).

Resource icons — `public/art/icons/` (`viewBox="0 0 48 48"`, front-on, not
isometric): `wood.svg`, `stone.svg`, `food.svg`, `iron-ore.svg`, `iron.svg`,
`worker.svg`.

## Contracts the drawing code relies on

- **Vehicle anchors.** Locomotives and wagons touch the track at (48, 64) in
  their 96×80 image: origin (0.5, 0.8). Steamships sit on the water at
  (80, 100) in their 160×128 image: origin (0.5, 0.78125). The worker's feet
  are at true bottom centre.
- **Facings.** north-east is up-right on screen (towards row − 1); south-east
  is down-right (column + 1); south-west is down-left (row + 1); north-west is
  up-left (column − 1).
- **Track.** Every piece meets a tile edge at its midpoint.
  `track-straight-column` joins the north-west and south-east edges;
  `track-straight-row` joins the north-east and south-west edges. A curve
  joins the two edges that meet at the corner it is named after.
- **Ground under buildings.** Draw plain grass under a building that stands on
  forest, rock or an ore deposit; keep shore under harbours and soil under farms.
- **Draw order.** Ascending column + row; at each depth ground, then track,
  then objects. A vehicle spanning two tiles sorts by its front-most tile.
