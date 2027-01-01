/**
 * Carries each character's "visible until" time across an edit. Characters typed or pasted
 * just before the caret get `expiresAt`; untouched characters keep their previous time.
 */
export function updateRevealTimes(
  prevValue: string,
  prevTimes: number[],
  nextValue: string,
  caret: number,
  expiresAt: number,
): number[] {
  const suffix = nextValue.length - caret;
  const limit = Math.min(caret, prevValue.length - suffix);
  let prefix = 0;
  while (prefix < limit && prevValue[prefix] === nextValue[prefix]) prefix++;

  return Array.from({ length: nextValue.length }, (_, i) => {
    if (i < prefix) return prevTimes[i] ?? 0;
    if (i >= caret) return prevTimes[prevValue.length - suffix + (i - caret)] ?? 0;
    return expiresAt;
  });
}

export function maskText(value: string, revealTimes: number[], now: number): string {
  return value
    .split('')
    .map((char, i) => ((revealTimes[i] ?? 0) > now ? char : '•'))
    .join('');
}
