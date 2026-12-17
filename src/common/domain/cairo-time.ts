/**
 * Business days follow Cairo local time (daily limits reset at midnight Cairo time).
 * We use the IANA zone, not a fixed UTC+2: Egypt observes DST (UTC+3), so a "day" can be 23 or 25 hours.
 * All timestamps are stored and passed around as UTC instants (`Date`).
 */
import { BadRequestError } from './errors';

const TIME_ZONE = 'Africa/Cairo';

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function localParts(instant: Date): LocalParts {
  const out: Record<string, number> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return out as unknown as LocalParts;
}

/** Cairo offset from UTC at the given instant, in milliseconds. */
function offsetMs(instant: Date): number {
  const p = localParts(instant);
  const asIfUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  return asIfUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** First instant of the given Cairo calendar day (handles DST days where 00:00 does not exist). */
function startOfCairoDay(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day);
  const offset1 = offsetMs(new Date(guess));
  let result = guess - offset1;
  const offset2 = offsetMs(new Date(result));
  if (offset2 !== offset1) result = guess - offset2;
  return new Date(result);
}

/** [start, end) of the Cairo calendar day containing `now`, as UTC instants. */
export function cairoDayBounds(now: Date): { start: Date; end: Date } {
  const p = localParts(now);
  const start = startOfCairoDay(p.year, p.month, p.day);
  const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const end = startOfCairoDay(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
  );
  return { start, end };
}

/** Cairo calendar date as 'YYYY-MM-DD' (use for promotion start/end dates). */
export function cairoDateKey(instant: Date): string {
  const p = localParts(instant);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** [start, end) of a requested Cairo calendar date, as UTC instants. */
export function cairoDayBoundsForDate(dateKey: string): {
  start: Date;
  end: Date;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new BadRequestError('date must be YYYY-MM-DD', 'INVALID_DATE');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = startOfCairoDay(year, month, day);
  if (cairoDateKey(start) !== dateKey) {
    throw new BadRequestError('invalid calendar date', 'INVALID_DATE');
  }
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = startOfCairoDay(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
  );
  return { start, end };
}
