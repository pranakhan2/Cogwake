// Small helpers for the words the debug window puts round numbers.

/** "1 branch", "3 branches", "0 trains". */
export function countOf(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
