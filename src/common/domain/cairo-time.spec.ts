import {
  cairoDateKey,
  cairoDayBounds,
  cairoDayBoundsForDate,
} from './cairo-time';

const HOUR = 3_600_000;

describe('cairoDayBounds', () => {
  it('winter day (UTC+2): midnight Cairo is 22:00Z the previous day', () => {
    const { start, end } = cairoDayBounds(new Date('2026-12-14T10:00:00Z'));
    expect(start.toISOString()).toBe('2026-12-13T22:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-14T22:00:00.000Z');
  });

  it('summer day (UTC+3): midnight Cairo is 21:00Z the previous day', () => {
    const { start, end } = cairoDayBounds(new Date('2026-07-10T10:00:00Z'));
    expect(start.toISOString()).toBe('2026-07-09T21:00:00.000Z');
    expect(end.toISOString()).toBe('2026-07-10T21:00:00.000Z');
  });

  it('an instant just before / after Cairo midnight falls in different days', () => {
    const before = cairoDayBounds(new Date('2026-12-14T21:59:59Z')); // 23:59:59 Cairo, Dec 14
    const after = cairoDayBounds(new Date('2026-12-14T22:00:00Z')); // 00:00:00 Cairo, Dec 15
    expect(before.end.getTime()).toBe(after.start.getTime());
    expect(cairoDateKey(new Date('2026-12-14T21:59:59Z'))).toBe('2026-12-14');
    expect(cairoDateKey(new Date('2026-12-14T22:00:00Z'))).toBe('2026-12-15');
  });

  it('the start is inclusive and the end exclusive', () => {
    const { start, end } = cairoDayBounds(new Date('2026-12-14T10:00:00Z'));
    expect(cairoDayBounds(start).start.getTime()).toBe(start.getTime());
    expect(cairoDayBounds(new Date(end.getTime() - 1)).start.getTime()).toBe(
      start.getTime(),
    );
    expect(cairoDayBounds(end).start.getTime()).toBe(end.getTime());
  });

  it('DST start day is 23 hours long (clocks jump at midnight, 2026-04-24)', () => {
    const { start, end } = cairoDayBounds(new Date('2026-04-24T12:00:00Z'));
    expect((end.getTime() - start.getTime()) / HOUR).toBe(23);
  });

  it('DST end day is 25 hours long (2026-10-29)', () => {
    const { start, end } = cairoDayBounds(new Date('2026-10-29T12:00:00Z'));
    expect((end.getTime() - start.getTime()) / HOUR).toBe(25);
  });
});

describe('cairoDayBoundsForDate', () => {
  it('uses Cairo midnight for winter and summer dates', () => {
    expect(cairoDayBoundsForDate('2026-12-14').start.toISOString()).toBe(
      '2026-12-13T22:00:00.000Z',
    );
    expect(cairoDayBoundsForDate('2026-07-10').start.toISOString()).toBe(
      '2026-07-09T21:00:00.000Z',
    );
  });

  it('rejects malformed dates', () => {
    expect(() => cairoDayBoundsForDate('14-12-2026')).toThrow();
    expect(() => cairoDayBoundsForDate('2026-02-30')).toThrow();
  });
});

describe('cairoDateKey', () => {
  it('formats the Cairo calendar date as YYYY-MM-DD', () => {
    expect(cairoDateKey(new Date('2026-12-03T09:00:00Z'))).toBe('2026-12-03');
    expect(cairoDateKey(new Date('2026-01-05T23:00:00Z'))).toBe('2026-01-06');
  });
});
