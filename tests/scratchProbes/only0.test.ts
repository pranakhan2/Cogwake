import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { followTheGoalCard } from '../guidance/guidedPlayer';
import { wrongStarts } from '../guidance/wrongStarts';

const directory = '/tmp/claude-0/s/395236309079/scratchpad/goalcard-only';
const only = process.env.PROBE_ONLY?.split(';') ?? null;
const cases = wrongStarts.flatMap((start, startIndex) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => ({ start, startIndex, seed })));
it('probe part 0', () => {
  cases.forEach((entry, index) => {
    const name = `${entry.startIndex}-${entry.seed}`;
    if (index % 4 !== 0 || (only !== null && !only.includes(name))) return;
    const game = new PlaythroughGame(entry.seed);
    entry.start.play(game);
    const record = followTheGoalCard(game, 7200);
    const firstLine = record.completedAtSeconds.get('firstLine');
    const firstPour = record.completedAtSeconds.get('firstPour');
    const ok = (firstLine ?? Infinity) <= 600 && record.longestStuckSeconds <= 30 && firstPour !== undefined;
    writeFileSync(`${directory}/${name}.log`, record.log.join('\n'));
    appendFileSync(`${directory}/summary.txt`, `${ok ? 'ok  ' : 'FAIL'} ${name} firstLine ${firstLine} stuck ${record.longestStuckSeconds} firstPour ${firstPour} last: ${record.log.at(-1)?.slice(0, 160)}\n`);
  });
}, 7_200_000);
