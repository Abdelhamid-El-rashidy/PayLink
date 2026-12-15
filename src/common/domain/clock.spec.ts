import { FakeClock } from '../testing/fake-clock';
import { SystemClock } from './clock';

describe('Clock', () => {
  it('SystemClock returns the current time', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });

  it('FakeClock can be set and advanced and returns defensive copies', () => {
    const clock = new FakeClock(new Date('2026-12-14T10:00:00Z'));
    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe('2026-12-14T10:01:00.000Z');
    clock.set(new Date('2026-12-15T00:00:00Z'));
    const t = clock.now();
    t.setFullYear(2000);
    expect(clock.now().toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });
});
