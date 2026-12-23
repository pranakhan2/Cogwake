// The 3D world on screen: owns the renderer and the scene, runs the frame
// loop that moves the game session on and draws its GameState, and wires up
// the camera, the map gestures and the interaction modes. The interface
// creates one with `createWorldView` and talks to it through `WorldView`.

import { ACESFilmicToneMapping, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type Texture } from 'three';
import type { BuildingId, TileCoordinate } from '../simulation';
import type { GameSession } from '../session/GameSession';
import type { InteractionState } from '../session/InteractionState';
import { Signal } from '../session/Signal';
import { CameraRig } from './camera/CameraRig';
import { MapGestures } from './camera/MapGestures';
import { MapPicker } from './camera/MapPicker';
import { EntityLayer } from './entities/EntityLayer';
import type { CartAnimationReadout } from './entities/roads/CartViews';
import { FrameDiagnostics, type FrameDiagnosticsReadout } from './FrameDiagnostics';
import { transportSourceOf } from './gameStateTransport';
import { MapInteraction } from './interaction/MapInteraction';
import { TransportToolbox } from './interaction/transport/TransportToolbox';
import type { TransportTools } from './interaction/transport/transportTools';
import { homeTileOf, IslandFocusTracker } from './islandFocus';
import { buildingFrontageTileIndices, occupiedTileIndices, structureFingerprint } from './structureFingerprint';
import type { TransportSource, TransportWorld } from './transportWorld';
import { addVignette } from './vignette';
import { atmosphere } from './world/atmosphere';
import { PostProcessing } from './world/PostProcessing';
import { FrameTimeMonitor, guessQualityTierForDevice, qualitySettings, tierBelow, type QualityPreference, type QualityTier } from './world/qualityTiers';
import { createSkyReflections } from './world/skyReflections';
import { WorldEnvironment } from './world/WorldEnvironment';

export interface WorldView {
  /** Glides the camera to centre on a tile; `zoomTiles` sets how far away the camera ends up. */
  focusOnTile(tile: TileCoordinate, zoomTiles?: number): void;
  /** Turns the camera round the point it looks at, as a two-finger twist does; the title screens drift with it. */
  turnCameraBy(deltaRadians: number): void;
  /** 'automatic' picks a tier from the device and steps down if frames run slow. */
  setQualityPreference(preference: QualityPreference): void;
  readonly qualityPreference: QualityPreference;
  /** The tier in use now (the automatic choice, or the override). */
  readonly qualityTier: QualityTier;
  readonly qualityChanged: Signal;
  /** Emitted after every drawn frame with the real seconds since the previous one. */
  readonly frameDrawn: Signal<number>;
  /** Frame times and draw counts, for diagnostics and tuning. */
  readonly diagnostics: FrameDiagnosticsReadout;
  /** Height of the ground at a world point (sea floor below sea level y = 0). */
  groundHeightAt(x: number, z: number): number;
  /** How each hand cart in sight is animated, for development checks. */
  cartAnimations(): readonly CartAnimationReadout[];
  /**
   * Where a world point appears in the container, in CSS pixels from its top
   * left, or null when it is behind the camera. Lets the interface pin HTML
   * labels to things in the world.
   */
  screenPositionOf(x: number, y: number, z: number): { readonly left: number; readonly top: number } | null;
  /**
   * Floats a gentle brass marker over each of these buildings, to point the
   * player at buildings that need their help. Each call replaces the whole
   * set: markers over buildings left out shrink away, and an empty list
   * clears them all. Ids of buildings that do not exist are ignored.
   */
  setAttentionMarkers(buildingIds: readonly BuildingId[]): void;
  /** Drawing track and roads, placing stations, choosing trains and removing track or roads on the map. */
  readonly transportTools: TransportTools;
  /** Stops the frame loop, removes the canvas and frees everything on the GPU. */
  dispose(): void;
}

/**
 * Creates the world view inside `container` (which it fills) and starts the
 * frame loop. The loop calls `session.advanceFrame` once per frame, so the
 * interface must not drive the session's clock itself. Railways, roads,
 * carts and heights come from `transport`, which by default reads them from
 * the session's GameState (see gameStateTransport.ts).
 */
export function createWorldView(container: HTMLElement, session: GameSession, interaction: InteractionState, transport: TransportSource = transportSourceOf(session)): WorldView {
  return new WorldViewRenderer(container, session, interaction, transport);
}

/** Longest real time one frame may move the world by; longer pauses are skipped, not replayed. */
const longestFrameSeconds = 0.1;

class WorldViewRenderer implements WorldView {
  readonly qualityChanged = new Signal();
  readonly frameDrawn = new Signal<number>();
  private readonly renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  private readonly scene = new Scene();
  private readonly environment: WorldEnvironment;
  private readonly entities: EntityLayer;
  private readonly rig: CameraRig;
  private readonly gestures: MapGestures;
  private readonly mapInteraction: MapInteraction;
  private readonly toolbox: TransportToolbox;
  private readonly frameMonitor = new FrameTimeMonitor();
  private readonly frameDiagnostics = new FrameDiagnostics(this.renderer);
  private readonly resizeObserver: ResizeObserver;
  private readonly removeVignette: () => void;
  private postProcessing: PostProcessing | null = null;
  private preference: QualityPreference = 'automatic';
  private tier: QualityTier = guessQualityTierForDevice();
  private lastFingerprint = '';
  private lastFrameTime: number | null = null;
  private elapsedSeconds = 0;
  private animationFrame = 0;
  private readonly viewportPixels = new Vector2(1, 1);
  private readonly islandFocus: IslandFocusTracker;
  private readonly skyReflections: Texture;

  constructor(private readonly container: HTMLElement, private readonly session: GameSession, interaction: InteractionState, private readonly transport: TransportSource) {
    const state = session.state;
    const world = transport.world();
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // Construction sites reveal their building from the ground up with a clipping plane of their own.
    this.renderer.localClippingEnabled = true;
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);
    this.removeVignette = addVignette(container);
    this.islandFocus = new IslandFocusTracker(interaction);

    this.environment = new WorldEnvironment(this.scene, { map: world.map, heights: world.heights, seed: state.seed });
    this.environment.lighting.configureRenderer(this.renderer);
    this.skyReflections = createSkyReflections(this.renderer);
    this.scene.environment = this.skyReflections;
    this.scene.environmentIntensity = atmosphere.skyReflectionIntensity;
    this.entities = new EntityLayer({
      overlay: this.environment.overlay,
      groundHeightAt: this.groundHeightAt,
      gradeGround: (formations) => this.environment.gradeGround(formations),
    });
    this.scene.add(this.entities.object);
    this.rig = new CameraRig(state.map.widthTiles, state.map.heightTiles, this.groundHeightAt);
    this.lookAtHomeDepot();

    const picker = new MapPicker({
      camera: this.rig.camera,
      viewportPixels: this.viewportPixels,
      smallMovingObjects: () => this.entities.smallMovingObjects(),
      buildingObjects: this.entities.buildingObjects,
      groundHeightAt: this.groundHeightAt,
    });
    this.toolbox = new TransportToolbox({
      picker,
      overlay: this.environment.overlay,
      markerParent: this.scene,
      groundHeightAt: this.groundHeightAt,
      transport,
      viewportPixels: this.viewportPixels,
      panView: (deltaX, deltaZ) => this.rig.panBy(deltaX, deltaZ, 0, 0),
      select: (selection) => interaction.select(selection),
      tileOnScreen: (tile) => this.screenPositionOf(tile.column, this.groundHeightAt(tile.column, tile.row), tile.row),
    });
    this.mapInteraction = new MapInteraction(
      {
        session,
        interaction,
        picker,
        overlay: this.environment.overlay,
        markerParent: this.scene,
        groundHeightAt: this.groundHeightAt,
        objectForSelection: (selection) => this.entities.objectFor(selection),
      },
      this.toolbox,
    );
    this.gestures = new MapGestures(this.renderer.domElement, this.rig, this.mapInteraction);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.applyQuality();
    this.animationFrame = requestAnimationFrame((time) => this.drawFrame(time));
  }

  get qualityPreference(): QualityPreference {
    return this.preference;
  }

  get qualityTier(): QualityTier {
    return this.tier;
  }

  get transportTools(): TransportTools {
    return this.toolbox;
  }

  get diagnostics(): FrameDiagnosticsReadout {
    return this.frameDiagnostics.readout;
  }

  readonly groundHeightAt = (x: number, z: number): number => this.environment.groundHeightAt(x, z);

  focusOnTile(tile: TileCoordinate, zoomTiles?: number): void {
    this.rig.flyTo(tile.column, tile.row, zoomTiles);
  }

  turnCameraBy(deltaRadians: number): void {
    this.rig.turnBy(deltaRadians, 0);
  }

  screenPositionOf(x: number, y: number, z: number): { readonly left: number; readonly top: number } | null {
    const projected = new Vector3(x, y, z).project(this.rig.camera);
    if (projected.z > 1) {
      return null;
    }
    return { left: ((projected.x + 1) / 2) * this.viewportPixels.x, top: ((1 - projected.y) / 2) * this.viewportPixels.y };
  }

  cartAnimations(): readonly CartAnimationReadout[] {
    return this.entities.transport.cartAnimations();
  }

  setAttentionMarkers(buildingIds: readonly BuildingId[]): void {
    this.entities.setAttentionMarkers(buildingIds);
  }

  setQualityPreference(preference: QualityPreference): void {
    this.preference = preference;
    this.tier = preference === 'automatic' ? guessQualityTierForDevice() : preference;
    this.frameMonitor.restart();
    this.applyQuality();
  }

  dispose(): void {
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    this.gestures.dispose();
    this.mapInteraction.dispose();
    this.toolbox.dispose();
    this.entities.dispose();
    this.environment.dispose();
    this.skyReflections.dispose();
    this.postProcessing?.dispose();
    this.removeVignette();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private drawFrame(time: number): void {
    this.animationFrame = requestAnimationFrame((nextTime) => this.drawFrame(nextTime));
    const realSeconds = this.lastFrameTime === null ? 0 : (time - this.lastFrameTime) / 1000;
    this.lastFrameTime = time;
    const deltaSeconds = Math.min(realSeconds, longestFrameSeconds);
    const scriptStart = performance.now();
    this.frameDiagnostics.startFrame();
    this.elapsedSeconds += deltaSeconds;

    this.session.advanceFrame(deltaSeconds);
    const state = this.session.state;
    const world = this.transport.world();
    this.synchroniseStructure(world);
    this.gestures.advance(deltaSeconds);
    this.rig.update(deltaSeconds);
    this.entities.setViewpoint(this.rig.camera.position, this.rig.distanceTiles);
    this.entities.update(state, this.session.gameData, world, this.session.tickProgress, deltaSeconds);
    this.mapInteraction.advance(deltaSeconds);
    this.environment.followLandStock(state, this.session.gameData, deltaSeconds);
    this.environment.advance(deltaSeconds, this.elapsedSeconds, this.rig.camera, this.rig.distanceTiles);
    this.islandFocus.advance(deltaSeconds, state, this.rig.target.x, this.rig.target.y);
    if (this.postProcessing === null) {
      this.renderer.render(this.scene, this.rig.camera);
    } else {
      this.postProcessing.render(deltaSeconds);
    }
    this.frameDiagnostics.endFrame(realSeconds, performance.now() - scriptStart);
    this.judgeFrameTime(realSeconds);
    this.frameDrawn.emit(realSeconds);
  }

  /** Railways and roads first: a new layout regrades the ground the buildings and scenery then stand on. */
  private synchroniseStructure(world: TransportWorld): void {
    const state = this.session.state;
    const transportChanged = this.entities.synchroniseTransport(world);
    const fingerprint = structureFingerprint(state);
    if (fingerprint !== this.lastFingerprint || transportChanged) {
      this.lastFingerprint = fingerprint;
      this.entities.synchronise(state);
      const occupied = occupiedTileIndices(state, this.entities.transport.occupiedTiles);
      this.environment.refreshScenery(occupied, buildingFrontageTileIndices(state), qualitySettings[this.tier].sceneryDensity);
    }
  }

  private judgeFrameTime(realSeconds: number): void {
    const tooSlow = this.frameMonitor.recordFrame(realSeconds);
    if (tooSlow && this.preference === 'automatic' && this.tier !== 'low') {
      this.tier = tierBelow(this.tier);
      this.applyQuality();
    }
  }

  private applyQuality(): void {
    const settings = qualitySettings[this.tier];
    this.environment.lighting.setShadowMapSize(settings.shadowMapSizePixels);
    if (settings.postProcessing && this.postProcessing === null) {
      this.postProcessing = new PostProcessing(this.renderer, this.scene, this.rig.camera);
    } else if (!settings.postProcessing && this.postProcessing !== null) {
      this.postProcessing.dispose();
      this.postProcessing = null;
    }
    // Forces the scenery to be redrawn at the new density on the next frame.
    this.lastFingerprint = '';
    this.resize();
    this.qualityChanged.emit();
  }

  private resize(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, qualitySettings[this.tier].maximumPixelRatio);
    this.viewportPixels.set(width, height);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.postProcessing?.setSize(width, height, pixelRatio);
    this.rig.setAspect(width / height);
  }

  private lookAtHomeDepot(): void {
    const tile = homeTileOf(this.session.state);
    const screenShortSide = Math.min(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.rig.frameStartingView(tile.column, tile.row, screenShortSide);
    this.rig.update(0);
  }
}
