// Movement log entries as plain text, for the log table and for copying.

import type { GameData } from '../../game-data';
import { gameSecondsAt } from '../state/stateAccess';
import type { Movement } from './movementTypes';

/** "12:04.5" — game time as minutes, seconds and tenths. */
export function formatGameTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

/** Whole numbers as they are; fractions (train cargo can be fractional) to two places. */
export function formatAmount(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export function movementSource(movement: Movement): string {
  return movement.from?.label ?? (movement.kind === 'moved' ? '?' : '—');
}

export function movementDestination(movement: Movement): string {
  return movement.to?.label ?? (movement.kind === 'moved' ? '?' : '—');
}

/** One line: "t=12:04.5  collected  3 wood  quarry #12 → depot #1". */
export function movementAsText(movement: Movement, data: GameData): string {
  const time = formatGameTime(gameSecondsAt(data, movement.tick));
  const goods = `${formatAmount(movement.amount)} ${movement.resource}`;
  return `t=${time}  tick ${movement.tick}  ${movement.kind}  ${goods}  ${movementSource(movement)} → ${movementDestination(movement)}`;
}

export function movementLogAsText(movements: readonly Movement[], data: GameData): string {
  return movements.map((movement) => movementAsText(movement, data)).join('\n');
}
