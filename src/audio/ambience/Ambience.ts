// The world's background: surf where the view takes in shore, a softer sea
// over open water, wind in the trees over forest, and now and then a bird
// over open land. Once a second it samples the tiles in view to learn what
// the camera is looking at, and the beds drift slowly towards the new mix.
// Birds are sparse and random, so nothing ever loops audibly. (The world has
// no night yet, so birds sing whenever there is land in view.)

import type { GameState } from '../../simulation';
import type { AudioGraph } from '../engine/AudioGraph';
import { ContinuousBed } from '../engine/ContinuousBed';
import type { SoundPlayer } from '../engine/SoundPlayer';
import { zoomDetail } from '../positioning/screenMix';
import type { WorldListener } from '../positioning/WorldListener';
import type { NoiseBank } from '../synthesis/noiseBank';
import { composeScene, emptyScene, oceanNearLand, type SceneComposition, type TerrainSample } from './sceneComposition';

/** The view changes slowly and the beds glide anyway: once a second is plenty. */
const secondsBetweenSurveys = 1;
/** Every this many tiles across and down is sampled: enough to tell sea from forest, cheap enough to ignore. */
const sampleStrideTiles = 2;
/** Ocean this close to land counts as shore, where waves break. */
const surfReachTiles = 2;
/** Without a 3D view (the stand-in world) the sea is all there is. */
const standInScene: SceneComposition = { shore: 0.5, openSea: 0.5, forest: 0, openLand: 0 };
const surfLevel = 0.9;
const openSeaLevel = 0.4;
const windLevel = 0.8;
/** Even over land, a little sea is always heard: these are islands. */
const quietestSea = 0.12;
/** Birds per second with nothing but open land in view, zoomed in. */
const birdsPerSecondOverLand = 0.22;

export class Ambience {
  private readonly sea: ContinuousBed;
  private readonly wind: ContinuousBed;
  private secondsSinceSurvey = secondsBetweenSurveys;
  private scene: SceneComposition = emptyScene;
  private detail = 1;
  private nearLand: { readonly map: GameState['map']; readonly flags: boolean[] } | null = null;

  constructor(
    graph: AudioGraph,
    noise: NoiseBank,
    private readonly player: SoundPlayer,
    private readonly listener: WorldListener | null,
  ) {
    this.sea = new ContinuousBed('seaWash', graph, 'ambience', noise);
    this.wind = new ContinuousBed('windInTrees', graph, 'ambience', noise);
  }

  advance(elapsedSeconds: number, state: GameState): void {
    this.secondsSinceSurvey += elapsedSeconds;
    if (this.secondsSinceSurvey >= secondsBetweenSurveys) {
      this.secondsSinceSurvey = 0;
      this.survey(state);
      // Zoomed out, the world is heard as a whole: a little quieter and more even.
      const closeness = 0.7 + 0.3 * this.detail;
      this.sea.set(closeness * Math.max(quietestSea, this.scene.shore * surfLevel + this.scene.openSea * openSeaLevel), 0);
      this.wind.set(closeness * this.scene.forest * windLevel, 0);
    }
    this.maybeSingABird(elapsedSeconds);
  }

  /** The beds running now, for the debug window. */
  running(): readonly ContinuousBed[] {
    return [this.sea, this.wind].filter((bed) => bed.isRunning);
  }

  stopAll(): void {
    this.sea.stop();
    this.wind.stop();
  }

  private survey(state: GameState): void {
    const listener = this.listener;
    if (listener === null) {
      this.scene = standInScene;
      return;
    }
    const map = state.map;
    const nearLandFlags = this.nearLandFlagsFor(map);
    const samples: TerrainSample[] = [];
    let mostCentral = { weight: 0, column: 0, row: 0 };
    for (let row = 0; row < map.heightTiles; row += sampleStrideTiles) {
      for (let column = 0; column < map.widthTiles; column += sampleStrideTiles) {
        const index = row * map.widthTiles + column;
        const tile = map.tiles[index];
        const weight = listener.centralityOf({ column, row });
        if (tile === undefined || weight <= 0) {
          continue;
        }
        samples.push({ terrain: tile.terrain, isNearLand: nearLandFlags[index] ?? false, weight });
        if (weight > mostCentral.weight) {
          mostCentral = { weight, column, row };
        }
      }
    }
    this.scene = composeScene(samples);
    const placement = mostCentral.weight > 0 ? listener.placementOf(mostCentral) : null;
    this.detail = placement === null ? 0 : zoomDetail(placement.tilesAcrossShortSide);
  }

  private nearLandFlagsFor(map: GameState['map']): boolean[] {
    if (this.nearLand?.map !== map) {
      this.nearLand = { map, flags: oceanNearLand(map.tiles.map((tile) => tile.terrain), map.widthTiles, surfReachTiles) };
    }
    return this.nearLand.flags;
  }

  private maybeSingABird(elapsedSeconds: number): void {
    const landInView = this.scene.openLand + this.scene.forest * 0.6;
    const birdsPerSecond = birdsPerSecondOverLand * landInView * (0.3 + 0.7 * this.detail);
    if (Math.random() < birdsPerSecond * elapsedSeconds) {
      this.player.play('birdSong', { gain: 0.35 + Math.random() * 0.35, pan: (Math.random() * 2 - 1) * 0.6 });
    }
  }
}
