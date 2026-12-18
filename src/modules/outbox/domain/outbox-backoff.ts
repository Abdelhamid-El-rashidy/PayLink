export function outboxBackoffMs(attempts: number, capMs: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(1000 * 2 ** exponent, capMs);
}

export function hasReachedMaxAttempts(
  attempts: number,
  maxAttempts: number,
): boolean {
  return attempts >= maxAttempts;
}
