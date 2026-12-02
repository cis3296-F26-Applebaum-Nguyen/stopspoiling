/**
 * Shows a game time in the user's own time zone, for example:
 *   "Today, 7:30 PM", "Tomorrow, 7:00 PM", "Yesterday, 8:00 PM", "Sat, Dec 6, 7:30 PM"
 *
 * "Today" and "Tomorrow" are worked out from local calendar days, so a game at
 * 11:30 PM local time still says "Today" even though it is the next day in UTC.
 * `timeZone` is only passed in tests. In the popup it uses the browser's zone.
 */
export function formatGameTime(startTimeUtc: string, now: Date, timeZone?: string): string {
  const start = new Date(startTimeUtc);
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(start);

  const dayDiff = localDayNumber(start, timeZone) - localDayNumber(now, timeZone);
  if (dayDiff === 0) return `Today, ${time}`;
  if (dayDiff === 1) return `Tomorrow, ${time}`;
  if (dayDiff === -1) return `Yesterday, ${time}`;

  const date = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(start);
  return `${date}, ${time}`;
}

/** Counts days since 1970 using the calendar date in the given time zone. */
function localDayNumber(date: Date, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    timeZone,
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Math.round(Date.UTC(get('year'), get('month') - 1, get('day')) / 86_400_000);
}
