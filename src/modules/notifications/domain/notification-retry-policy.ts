export type RetryDecision = { retry: true; delayMs: number } | { retry: false };

export class NotificationRetryPolicy {
  constructor(private readonly delaysSeconds: readonly number[]) {}

  next(retriesSoFar: number): RetryDecision {
    if (retriesSoFar >= this.delaysSeconds.length) return { retry: false };
    return { retry: true, delayMs: this.delaysSeconds[retriesSoFar] * 1000 };
  }

  get maxRetries(): number {
    return this.delaysSeconds.length;
  }
}
