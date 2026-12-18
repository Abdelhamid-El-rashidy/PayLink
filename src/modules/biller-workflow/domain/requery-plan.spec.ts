import { planRequeryTimes } from './requery-plan';

describe('planRequeryTimes', () => {
  const from = new Date('2026-12-17T10:00:00.000Z');

  it('schedules one attempt per configured delay', () => {
    const times = planRequeryTimes(from, [1, 5, 15]);
    expect(times.map((time) => time.toISOString())).toEqual([
      '2026-12-17T10:01:00.000Z',
      '2026-12-17T10:05:00.000Z',
      '2026-12-17T10:15:00.000Z',
    ]);
  });

  it('returns nothing when no delays are configured', () => {
    expect(planRequeryTimes(from, [])).toEqual([]);
  });
});
