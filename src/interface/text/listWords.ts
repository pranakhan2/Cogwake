// Joining words into an English list, for every sentence that names several things.

/** "a", "a and b", "a, b and c". */
export function joinAsSentence(parts: readonly string[]): string {
  if (parts.length <= 1) {
    return parts.join('');
  }
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
