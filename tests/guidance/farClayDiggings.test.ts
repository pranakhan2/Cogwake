// Where the clay diggers need a second cottage, the wood for it is asked for
// once, not put on and taken off the ship by turns, and if a river keeps that
// wood from the harbour Ada says so and offers a road across. A long
// guided game (see vitest.config.ts); the rule itself is tested quickly in
// overseasMaterials.test.ts.

import { describe, expect, it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { startOfChapterThree } from './chapterThreeStart';
import { followTheGoalCard } from './guidedPlayer';

/**
 * On this seed the clay lies beyond a walk of the first cottage, and in this
 * start a river with no bridge parts the depot, with home's wood, from the harbour.
 */
const seedWithFarDiggings = 2;
const limitSeconds = 40 * 60;
/**
 * Everything, what is short, grain; wood for the second cottage, grain; clay
 * for the way home; wood for a second pit, grain: eight, with one over.
 */
const mostChangesOfLoad = 9;

describe('clay dug far from the first cottage', () => {
  it('asks once for the wood for a second cottage, and stakes out a road when none can reach the harbour', () => {
    const game = new PlaythroughGame(seedWithFarDiggings, startOfChapterThree(seedWithFarDiggings));
    const { log: story, completedAtSeconds } = followTheGoalCard(game, limitSeconds, 'clayHome');
    const changesOfLoad = story.filter((line) => line.includes(': loaded '));
    expect(changesOfLoad.length, story.join('\n')).toBeLessThanOrEqual(mostChangesOfLoad);
    expect(story.some((line) => /homeHarbourCutOff: staked out \d+ tiles of road/.test(line)), story.join('\n')).toBe(true);
    expect(completedAtSeconds.get('clayHome'), story.join('\n')).toBeDefined();
  });
});
