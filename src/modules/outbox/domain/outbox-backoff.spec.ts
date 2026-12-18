import { hasReachedMaxAttempts, outboxBackoffMs } from './outbox-backoff';

describe('outbox backoff', () => {
  it('doubles the delay with every attempt starting at one second', () => {
    expect(outboxBackoffMs(1, 60000)).toBe(1000);
    expect(outboxBackoffMs(2, 60000)).toBe(2000);
    expect(outboxBackoffMs(3, 60000)).toBe(4000);
    expect(outboxBackoffMs(4, 60000)).toBe(8000);
  });

  it('never exceeds the cap', () => {
    expect(outboxBackoffMs(20, 60000)).toBe(60000);
  });

  it('treats zero attempts like the first attempt', () => {
    expect(outboxBackoffMs(0, 60000)).toBe(1000);
  });

  it('reports when the attempt budget is used up', () => {
    expect(hasReachedMaxAttempts(14, 15)).toBe(false);
    expect(hasReachedMaxAttempts(15, 15)).toBe(true);
    expect(hasReachedMaxAttempts(16, 15)).toBe(true);
  });
});
