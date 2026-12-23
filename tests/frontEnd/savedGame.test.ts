// The main menu knows whether there is a game to continue: nothing, a game
// (with its complexity and a line about it), or a damaged slot, which counts
// as no save. Storage is a stand-in for the browser's localStorage.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { describeSavedGame, readSavedGame } from '../../src/interface/frontEnd/savedGame';
import { createNewGame, saveGameToJson } from '../../src/simulation';

const seed = 1234;

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  Object.assign(globalThis, { window: { localStorage: storage } });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'window');
});

describe('save presence', () => {
  it('finds no save in an empty slot', () => {
    expect(readSavedGame().kind).toBe('none');
  });

  it('treats a damaged slot as no save', () => {
    storage.setItem('cogwake.autosave', '{"not": "a save"');
    expect(readSavedGame().kind).toBe('none');
  });

  it('finds a saved game with the complexity it was started at', () => {
    storage.setItem('cogwake.autosave', saveGameToJson(createNewGame(seed)));
    storage.setItem('cogwake.autosave.complexity', 'intricate');
    const saved = readSavedGame();
    expect(saved.kind).toBe('game');
    expect(saved.kind === 'game' ? saved.complexity : null).toBe('intricate');
    expect(saved.kind === 'game' ? saved.state.seed : null).toBe(seed);
  });

  it('plays a save from before complexity levels at the designed balance', () => {
    storage.setItem('cogwake.autosave', saveGameToJson(createNewGame(seed)));
    const saved = readSavedGame();
    expect(saved.kind === 'game' ? saved.complexity : null).toBe('steady');
  });

  it('describes a saved game by its island, its goal and its time', () => {
    const state = createNewGame(seed);
    state.tick = 75 * 60 * gameData.simulation.ticksPerSecond;
    const homeIslandName = Object.values(state.islands).find((island) => island.role === 'home')?.name ?? '';
    expect(describeSavedGame(state, gameData)).toBe(`${homeIslandName} · Chapter 1 · Goal 1 of ${gameData.milestones.filter((milestone) => milestone.chapter === 1).length}: A first line · 1 h 15 min on the island`);
  });
});
