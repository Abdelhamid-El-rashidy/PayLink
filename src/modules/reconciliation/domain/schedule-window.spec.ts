import {
  cairoMinutesOfDay,
  hasReachedTimeOfDay,
  parseTimeOfDay,
} from './schedule-window';

describe('schedule window', () => {
  it('converts an instant to Cairo minutes of the day in winter time', () => {
    expect(cairoMinutesOfDay(new Date('2026-12-17T00:00:00.000Z'))).toBe(120);
    expect(cairoMinutesOfDay(new Date('2026-12-17T23:30:00.000Z'))).toBe(90);
  });

  it('follows summer time when Egypt observes it', () => {
    expect(cairoMinutesOfDay(new Date('2026-07-01T00:00:00.000Z'))).toBe(180);
  });

  it('parses HH:MM and falls back to 01:30 on bad input', () => {
    expect(parseTimeOfDay('01:30')).toBe(90);
    expect(parseTimeOfDay('23:59')).toBe(1439);
    expect(parseTimeOfDay('nonsense')).toBe(90);
    expect(parseTimeOfDay('25:00')).toBe(90);
  });

  it('reports whether the configured time has been reached in Cairo', () => {
    expect(
      hasReachedTimeOfDay(new Date('2026-12-17T23:29:00.000Z'), '01:30'),
    ).toBe(false);
    expect(
      hasReachedTimeOfDay(new Date('2026-12-17T23:30:00.000Z'), '01:30'),
    ).toBe(true);
  });
});
