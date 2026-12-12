// Everything in the world that is not a game entity: the ground, the sea and
// rivers, the sky and haze, the sunlight and the scenery. Built once per game
// from the tile map, the height levels and the seed; afterwards it animates,
// refits its shadows to the view, grades the ground under whatever is built
// and clears scenery from tiles that get built on; forests, rock, ore and
// fields show how much the land still holds.

import { Fog, Vector3, type PerspectiveCamera, type Scene } from 'three';
import type { GameData } from '../../game-data';
import { groundRuleFor, shareOfFullOnTile, type GameState } from '../../simulation';
import { atmosphere } from './atmosphere';
import type { GroundFormations } from './groundFormations';
import { GroundField, type GroundShapeSources } from './GroundField';
import type { GroundOverlay } from './GroundOverlay';
import { LandStockView } from './scenery/LandStockView';
import { SceneryLayer } from './scenery/SceneryLayer';
import { scatterScenery } from './scenery/sceneryScatter';
import { SkyDome } from './SkyDome';
import { createTerrain, type Terrain } from './terrainMesh';
import { WaterSurface } from './WaterSurface';
import { WorldLighting } from './WorldLighting';

/** The haze starts a little beyond what the camera looks at and swallows the far sea. */
const hazeStartFactor = 1.3;
const hazeEndFactor = 5.5;

export class WorldEnvironment {
  readonly field: GroundField;
  readonly lighting: WorldLighting;
  private readonly terrain: Terrain;
  private readonly water: WaterSurface;
  private readonly sky = new SkyDome();
  private readonly scenery: SceneryLayer;
  private readonly landStock: LandStockView;
  private readonly fog = new Fog(atmosphere.hazeColour, 30, 150);

  constructor(private readonly scene: Scene, ground: GroundShapeSources) {
    const { map, seed } = ground;
    const mapCentre = new Vector3((map.widthTiles - 1) / 2, 0, (map.heightTiles - 1) / 2);
    this.field = new GroundField(ground);
    this.terrain = createTerrain(this.field, seed, map.widthTiles, map.heightTiles);
    this.water = new WaterSurface(this.field, mapCentre.x, mapCentre.z);
    this.lighting = new WorldLighting(scene, mapCentre);
    const sceneryItems = scatterScenery(map, seed, this.field.groundHeightAt);
    this.landStock = new LandStockView(sceneryItems);
    this.scenery = new SceneryLayer(sceneryItems, this.field.groundHeightAt, this.landStock);
    scene.fog = this.fog;
    scene.background = atmosphere.hazeColour;
    scene.add(this.terrain.mesh, this.water.mesh, this.sky.mesh, this.scenery.object);
  }

  get overlay(): GroundOverlay {
    return this.terrain.overlay;
  }

  get terrainMesh(): Terrain['mesh'] {
    return this.terrain.mesh;
  }

  readonly groundHeightAt = (x: number, z: number): number => this.field.groundHeightAt(x, z);

  /** Grades the ground under track, roads and buildings; call before anything is placed on the new ground. */
  gradeGround(formations: GroundFormations): void {
    this.terrain.refreshSamples(this.field.applyFormations(formations));
  }

  /** Hides scenery on built tiles, and tall scenery in front of buildings; call when anything is built or removed, or the density changes. */
  refreshScenery(occupiedTileIndices: ReadonlySet<number>, frontageTileIndices: ReadonlySet<number>, density: number): void {
    this.scenery.refresh(occupiedTileIndices, frontageTileIndices, density);
  }

  /** Brings forests, rock, ore and fields in line with what the land holds; call every frame. */
  followLandStock(state: GameState, data: GameData, deltaSeconds: number): void {
    const shareOfTile = (tileIndex: number): number => {
      const terrain = state.map.tiles[tileIndex]?.terrain;
      const ground = terrain === undefined ? null : groundRuleFor(data, terrain);
      return ground === null ? 1 : shareOfFullOnTile(state, ground, tileIndex);
    };
    const changed = this.landStock.follow(shareOfTile, deltaSeconds);
    if (changed.length > 0) {
      this.scenery.redraw(changed);
    }
  }

  advance(deltaSeconds: number, elapsedSeconds: number, camera: PerspectiveCamera, cameraDistance: number): void {
    this.water.advance(elapsedSeconds);
    this.scenery.advance(deltaSeconds);
    this.terrain.overlay.advance(deltaSeconds, elapsedSeconds);
    this.sky.followCamera(camera);
    this.lighting.fitShadowsToView(camera);
    this.fog.near = cameraDistance * hazeStartFactor;
    this.fog.far = cameraDistance * hazeEndFactor;
  }

  dispose(): void {
    this.scene.remove(this.terrain.mesh, this.water.mesh, this.sky.mesh, this.scenery.object);
    this.terrain.dispose();
    this.water.dispose();
    this.sky.dispose();
    this.scenery.dispose();
  }
}
