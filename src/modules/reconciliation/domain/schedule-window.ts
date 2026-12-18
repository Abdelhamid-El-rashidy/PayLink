const CAIRO_ZONE = 'Africa/Cairo';

export function cairoMinutesOfDay(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CAIRO_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(
    parts.find((part) => part.type === 'minute')?.value ?? '0',
  );
  return hour * 60 + minute;
}

export function parseTimeOfDay(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return 90;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return 90;
  return hour * 60 + minute;
}

export function hasReachedTimeOfDay(instant: Date, timeOfDay: string): boolean {
  return cairoMinutesOfDay(instant) >= parseTimeOfDay(timeOfDay);
}
