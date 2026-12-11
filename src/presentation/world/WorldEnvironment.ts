// Everything in the world that is not a game entity: the ground, the sea,
// the sky and haze, the sunlight and the scenery. Built once per game from
// the tile map and seed; afterwards it only animates, refits its shadows to
// the view, and clears scenery from tiles that get built on.

import { Fog, Vector3, type PerspectiveCamera, type Scene } from 'three';
import type { GameState } from '../../simulation';
import { atmosphere } from './atmosphere';
import { buildGroundField, type GroundField } from './GroundField';
import type { GroundOverlay } from './GroundOverlay';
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
  private readonly fog = new Fog(atmosphere.hazeColour, 30, 150);

  constructor(private readonly scene: Scene, state: GameState) {
    const { map, seed } = state;
    const mapCentre = new Vector3((map.widthTiles - 1) / 2, 0, (map.heightTiles - 1) / 2);
    this.field = buildGroundField(map, seed);
    this.terrain = createTerrain(this.field, seed, map.widthTiles, map.heightTiles);
    this.water = new WaterSurface(this.field, mapCentre.x, mapCentre.z);
    this.lighting = new WorldLighting(scene, mapCentre);
    this.scenery = new SceneryLayer(scatterScenery(map, seed, this.field.groundHeightAt), this.field.groundHeightAt);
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

  groundHeightAt(x: number, z: number): number {
    return this.field.groundHeightAt(x, z);
  }

  /** Hides scenery on built tiles, and tall scenery in front of buildings; call when buildings or track change, or the density does. */
  refreshScenery(occupiedTileIndices: ReadonlySet<number>, frontageTileIndices: ReadonlySet<number>, density: number): void {
    this.scenery.refresh(occupiedTileIndices, frontageTileIndices, density);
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
