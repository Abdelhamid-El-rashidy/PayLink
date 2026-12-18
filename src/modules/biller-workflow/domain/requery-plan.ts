export function planRequeryTimes(
  from: Date,
  delaysMinutes: readonly number[],
): Date[] {
  return delaysMinutes.map(
    (minutes) => new Date(from.getTime() + minutes * 60000),
  );
}
