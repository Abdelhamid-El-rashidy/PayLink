import { Clock } from '../domain/clock';

/** Test double: freeze, set and advance time deterministically. */
export class FakeClock extends Clock {
  constructor(private current: Date = new Date('2026-12-14T10:00:00Z')) {
    super();
  }
  now(): Date {
    return new Date(this.current);
  }
  set(date: Date): void {
    this.current = new Date(date);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
