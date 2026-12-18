import { NotificationRetryPolicy } from './notification-retry-policy';

describe('NotificationRetryPolicy', () => {
  const policy = new NotificationRetryPolicy([10, 60, 300]);

  it('retries three times with the configured delays', () => {
    expect(policy.next(0)).toEqual({ retry: true, delayMs: 10000 });
    expect(policy.next(1)).toEqual({ retry: true, delayMs: 60000 });
    expect(policy.next(2)).toEqual({ retry: true, delayMs: 300000 });
  });

  it('gives up after the last retry', () => {
    expect(policy.next(3)).toEqual({ retry: false });
    expect(policy.next(9)).toEqual({ retry: false });
  });

  it('exposes the number of retries', () => {
    expect(policy.maxRetries).toBe(3);
  });

  it('never retries when no delays are configured', () => {
    expect(new NotificationRetryPolicy([]).next(0)).toEqual({ retry: false });
  });
});
