// The sounds of the world itself. After every run of ticks it compares the
// world with its previous snapshot: what happened (events, each played once
// where it happened) and what is busy (activities, played as rhythms and
// beds while they last). Between ticks it keeps the busy sounds going,
// placed by the camera. It reads the GameState and never changes it.

import type { GameSession } from '../../session';
import type { AudioGraph } from '../engine/AudioGraph';
import type { SoundPlayer } from '../engine/SoundPlayer';
import { detectWorldEvents } from '../listening/detectWorldEvents';
import { fullTrainSpeedTilesPerSecond } from '../listening/trainReadings';
import { describeActivity, type Activity } from '../listening/worldActivity';
import { takeWorldSnapshot, type WorldSnapshot } from '../listening/worldSnapshot';
import type { WorldListener } from '../positioning/WorldListener';
import { silence } from '../positioning/screenMix';
import { ActivityBeds } from './ActivityBeds';
import { ActivityRhythms } from './ActivityRhythms';
import { selectAudibleSources } from './audibleSources';
import { loudestSourcesHeard } from './rhythmPatterns';
import { playWorldEvent } from './worldEventSounds';

/** Activity not refreshed by a tick for this long (the game is paused or stalled) has stopped. */
const activityLifetimeMilliseconds = 400;

export class WorldSounds {
  private previous: WorldSnapshot;
  private activities: readonly Activity[] = [];
  private activitiesSeenAt = 0;
  /** Works the player cancelled since the last tick: they vanish without being finished. */
  private readonly cancelledWorksIds = new Set<string>();
  private readonly rhythms: ActivityRhythms;
  private readonly beds: ActivityBeds;
  private readonly unsubscribers: (() => void)[];

  constructor(
    private readonly session: GameSession,
    private readonly player: SoundPlayer,
    graph: AudioGraph,
    private readonly listener: WorldListener | null,
    /** False while sound is off: then the world is not even looked at. */
    private readonly isListening: () => boolean,
  ) {
    this.previous = takeWorldSnapshot(session.state);
    this.rhythms = new ActivityRhythms(player);
    this.beds = new ActivityBeds(graph, player.noiseBank);
    this.unsubscribers = [
      session.commandSucceeded.add(({ command }) => {
        if (command.kind === 'cancelWorks') {
          this.cancelledWorksIds.add(command.worksId);
        }
      }),
    ];
  }

  /** Keeps the busy sounds going; call several times a second with the audio clock's time. */
  advance(now: number): void {
    const listener = this.listener;
    const isFresh = !this.session.isPaused && performance.now() - this.activitiesSeenAt < activityLifetimeMilliseconds;
    const heard = listener === null || !isFresh ? [] : selectAudibleSources(this.activities, (activity) => listener.mixAt(activity.position), loudestSourcesHeard);
    const trainTilesPerSecond = fullTrainSpeedTilesPerSecond(this.session.gameData) * this.session.speed;
    this.rhythms.advance(now, heard, trainTilesPerSecond);
    this.beds.advance(heard);
  }

  /** Starts afresh from the world as it is, after a time without listening (sound was off). */
  resynchronise(): void {
    this.previous = takeWorldSnapshot(this.session.state);
    this.activities = [];
    this.rhythms.silence();
  }

  runningBedNames(): string[] {
    return this.beds.running().map((bed) => bed.name);
  }

  dispose(): void {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.beds.stopAll();
  }

  /** Compares the world with the last snapshot; call after every run of ticks. */
  hearTicks(): void {
    if (!this.isListening()) {
      return;
    }
    const next = takeWorldSnapshot(this.session.state);
    const fullSpeedTilesPerTick = fullTrainSpeedTilesPerSecond(this.session.gameData) / this.session.gameData.simulation.ticksPerSecond;
    for (const event of detectWorldEvents(this.previous, next, this.cancelledWorksIds)) {
      playWorldEvent(this.player, event, (placed) => (placed.position === null || this.listener === null ? silence : this.listener.mixAt(placed.position)));
    }
    this.activities = describeActivity(this.previous, next, fullSpeedTilesPerTick);
    this.activitiesSeenAt = performance.now();
    this.cancelledWorksIds.clear();
    this.previous = next;
  }
}
