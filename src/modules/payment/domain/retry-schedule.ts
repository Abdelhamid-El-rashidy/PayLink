export const RETRY_DELAYS_MINUTES = [1, 5, 15] as const;

export function nextRetryAt(now: Date, retryCount: number): Date | null {
  if (retryCount < 0 || retryCount >= RETRY_DELAYS_MINUTES.length) {
    return null;
  }
  const delayMinutes = RETRY_DELAYS_MINUTES[retryCount];
  return new Date(now.getTime() + delayMinutes * 60_000);
}
