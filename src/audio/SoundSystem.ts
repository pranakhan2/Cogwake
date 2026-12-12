// The sound system while it runs: the mixing graph and the players, the
// world's sounds placed by the camera, the ambience, and the interface's
// sounds, all following the player's sound settings. Loaded lazily by
// soundSwitch on the first touch, click or key press, so none of this is
// downloaded or run before the player could hear it.

import type { GameSession } from '../session';
import { Ambience } from './ambience/Ambience';
import { AudioGraph } from './engine/AudioGraph';
import { ContinuousBed } from './engine/ContinuousBed';
import { SoundPlayer } from './engine/SoundPlayer';
import type { ActiveVoice } from './engine/VoiceLimiter';
import { InterfaceSounds, type InterfaceHooks } from './interface/InterfaceSounds';
import { WorldListener, type WorldProjection } from './positioning/WorldListener';
import { bedRecipes, type BedName } from './recipes/bedRecipes';
import { soundCatalogue, type SoundName } from './soundCatalogue';
import { ScriptTimer } from './engine/ScriptTimer';
import { WorldSounds } from './world/WorldSounds';

/** World sounds are re-placed this often; often enough to follow a pan, rarely enough to cost nothing. */
const updatesPerSecond = 15;
/** An auditioned bed plays this long. */
const bedAuditionSeconds = 4;
/** Long enough for a bed's level to glide down to silence before it is stopped. */
const bedFadeMilliseconds = 1500;

export interface SoundSystemHost {
  readonly session: GameSession;
  /** Null when the 3D world could not start: then only the interface and the sea are heard. */
  readonly worldView: WorldProjection | null;
  /** The element the world is drawn in, whose size the camera's view fills. */
  readonly worldElement: HTMLElement;
}

export interface RunningSoundSystem {
  connectInterface(hooks: InterfaceHooks): void;
  playInterfaceSound(name: SoundName): void;
  /** Plays a sound or a bed by name, centrally, for the debug window. */
  audition(name: SoundName | BedName): void;
  activeVoices(): readonly ActiveVoice[];
  runningBedNames(): string[];
  playCounts(): Readonly<Record<string, number>>;
  /** Every one-shot sound and bed, by name, for auditioning. */
  readonly auditionNames: readonly (SoundName | BedName)[];
  /** Script time sound spent over the last whole second, in milliseconds: its whole cost to the frame budget. */
  readonly scriptMillisecondsPerSecond: number;
  dispose(): void;
}

const auditionNames: readonly (SoundName | BedName)[] = [...(Object.keys(soundCatalogue) as SoundName[]), ...(Object.keys(bedRecipes) as BedName[])];

export function startSoundSystem(context: AudioContext, host: SoundSystemHost): RunningSoundSystem {
  const { session } = host;
  const preferences = session.preferences;
  const graph = new AudioGraph(context);
  const player = new SoundPlayer(graph);
  const listener = host.worldView === null ? null : new WorldListener(host.worldView, host.worldElement);
  const world = new WorldSounds(session, player, graph, listener, () => !graph.isMuted);
  const ambience = new Ambience(graph, player.noiseBank, player, listener);
  const interfaceSounds = new InterfaceSounds(session, player);
  const auditionBeds = new Map<BedName, ContinuousBed>();

  const applyPreferences = () => {
    const sound = preferences.sound;
    graph.setVolumes({ effects: sound.effectsVolume, ambience: sound.ambienceVolume });
    if (sound.soundOn && graph.isMuted) {
      world.resynchronise();
    }
    graph.setMuted(!sound.soundOn);
  };
  applyPreferences();

  const scriptTime = new ScriptTimer();
  let secondsSinceUpdate = 0;
  const update = (elapsedSeconds: number) => {
    secondsSinceUpdate += elapsedSeconds;
    if (secondsSinceUpdate < 1 / updatesPerSecond || graph.isMuted || context.state !== 'running') {
      return;
    }
    scriptTime.measure(() => {
      world.advance(context.currentTime);
      ambience.advance(secondsSinceUpdate, session.state);
      interfaceSounds.advance(secondsSinceUpdate);
      player.releaseFinished();
    });
    secondsSinceUpdate = 0;
  };
  const unsubscribers = [
    session.frameAdvanced.add(update),
    session.ticksRan.add(() => scriptTime.measure(() => world.hearTicks())),
    preferences.soundChanged.add(applyPreferences),
  ];

  return {
    connectInterface: (hooks) => interfaceSounds.connect(hooks),
    playInterfaceSound: (name) => interfaceSounds.play(name),
    audition: (name) => {
      if (name in soundCatalogue) {
        player.play(name as SoundName, { details: { count: 6 } });
        return;
      }
      const bedName = name as BedName;
      const bed = auditionBeds.get(bedName) ?? new ContinuousBed(bedName, graph, 'ambience', player.noiseBank);
      auditionBeds.set(bedName, bed);
      bed.set(0.8, 0);
      window.setTimeout(() => {
        bed.set(0, 0);
        window.setTimeout(() => bed.stop(), bedFadeMilliseconds);
      }, bedAuditionSeconds * 1000);
    },
    activeVoices: () => player.activeVoices(),
    runningBedNames: () => [...world.runningBedNames(), ...ambience.running().map((bed) => bed.name), ...[...auditionBeds.values()].filter((bed) => bed.isRunning).map((bed) => `${bed.name} (audition)`)],
    playCounts: () => Object.fromEntries(player.playCounts()),
    auditionNames,
    get scriptMillisecondsPerSecond() {
      return scriptTime.millisecondsPerSecond;
    },
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      interfaceSounds.dispose();
      world.dispose();
      ambience.stopAll();
      auditionBeds.forEach((bed) => bed.stop());
      listener?.dispose();
    },
  };
}
