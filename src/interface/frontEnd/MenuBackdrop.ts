// The calm scene behind the title screens: the live 3D world at low quality,
// looking over the player's saved island (or a fine generated one), with the
// camera slowly turning round it. Nothing is simulated: the world stands
// paused while the sea, sky and steam move. With reduced motion the camera
// holds still; without WebGL a painted gradient in the game's colours stands in.

import { createWorldView, type WorldView } from '../../presentation';
import { GameSession } from '../../session';
import { createNewGame, Simulation, type GameState } from '../../simulation';

/** A seed whose home island reads well from above: hills, forest, a river and a long coast. */
const backdropSeed = 1234;
/** A full turn round the island takes about three minutes: movement you notice only when you look for it. */
const turnRadiansPerSecond = (Math.PI * 2) / 180;
/** Far enough out to show most of the (large) home island as the view turns. */
const viewingDistanceTiles = 44;

export class MenuBackdrop {
  private worldView: WorldView | null = null;
  private reducesMotion: boolean;

  constructor(
    private readonly container: HTMLElement,
    reducesMotion: boolean,
  ) {
    this.reducesMotion = reducesMotion;
  }

  /** Draws the scene; `savedState` (copied, never changed) shows the player's own island. */
  show(savedState: GameState | null): void {
    const state = savedState === null ? createNewGame(backdropSeed) : structuredClone(savedState);
    const session = new GameSession(new Simulation(state), false);
    session.togglePause();
    try {
      const worldView = createWorldView(this.container, session, session.interaction);
      worldView.setQualityPreference('low');
      const home = Object.values(state.islands).find((island) => island.role === 'home');
      if (home !== undefined) {
        worldView.focusOnTile(home.centreTile, viewingDistanceTiles);
      }
      worldView.frameDrawn.add((seconds) => {
        if (!this.reducesMotion) {
          worldView.turnCameraBy(turnRadiansPerSecond * seconds);
        }
      });
      this.worldView = worldView;
    } catch (problem) {
      console.warn('The 3D world could not start behind the title screens; showing a painted sky instead.', problem);
      this.container.replaceChildren();
      this.container.classList.add('front-end-painted-backdrop');
    }
  }

  setReducesMotion(reducesMotion: boolean): void {
    this.reducesMotion = reducesMotion;
  }

  /** Frees the GPU before the game's own world view takes the container. */
  dispose(): void {
    this.worldView?.dispose();
    this.worldView = null;
    this.container.classList.remove('front-end-painted-backdrop');
  }
}
