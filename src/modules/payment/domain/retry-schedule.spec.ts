import { nextRetryAt, RETRY_DELAYS_MINUTES } from './retry-schedule';

describe('retry-schedule', () => {
  it('defines delays of 1, 5, and 15 minutes', () => {
    expect(RETRY_DELAYS_MINUTES).toEqual([1, 5, 15]);
  });

  it('returns +1 min for retryCount 0', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    expect(nextRetryAt(now, 0)).toEqual(new Date('2026-12-14T10:01:00.000Z'));
  });

  it('returns +5 min for retryCount 1', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    expect(nextRetryAt(now, 1)).toEqual(new Date('2026-12-14T10:05:00.000Z'));
  });

  it('returns +15 min for retryCount 2', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    expect(nextRetryAt(now, 2)).toEqual(new Date('2026-12-14T10:15:00.000Z'));
  });

  it('returns null when retryCount >= 3', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    expect(nextRetryAt(now, 3)).toBeNull();
    expect(nextRetryAt(now, 4)).toBeNull();
  });

  it('does not mutate the input Date', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    const originalTime = now.getTime();

    const scheduled = nextRetryAt(now, 0);

    expect(now.getTime()).toBe(originalTime);
    expect(scheduled).not.toBe(now);
  });
});
