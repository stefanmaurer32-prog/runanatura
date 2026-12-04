const zone = 'Europe/Zurich';
const dateKeyFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const offsetFormatter = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' });
const dayFormatter = new Intl.DateTimeFormat('de-CH', { dateStyle: 'full', timeZone: 'UTC' });
const weekFormatter = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const timeFormatter = new Intl.DateTimeFormat('de-CH', { timeStyle: 'short', timeZone: zone });
const timestampFormatter = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone });

export function calendarDateKey(value: Date | string) {
  return dateKeyFormatter.format(typeof value === 'string' ? new Date(value) : value);
}

function noon(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

function shift(date: string, days: number) {
  const value = noon(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function zurichMondayMidnight(date: string) {
  const offset = offsetFormatter.formatToParts(noon(date)).find(part => part.type === 'timeZoneName')?.value.slice(3) || '+00:00';
  return new Date(`${date}T00:00:00${offset}`).toISOString();
}

export function getCalendarWeek(input: unknown, now = new Date()) {
  const candidate = typeof input === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(input) ? noon(input) : null;
  const date = candidate && !isNaN(candidate.getTime()) && candidate.toISOString().slice(0, 10) === input
    ? candidate.toISOString().slice(0, 10)
    : calendarDateKey(now);
  const monday = shift(date, -((noon(date).getUTCDay() + 6) % 7));
  const next = shift(monday, 7);

  return {
    monday,
    previous: shift(monday, -7),
    next,
    from: zurichMondayMidnight(monday),
    to: zurichMondayMidnight(next),
    label: weekFormatter.formatRange(noon(monday), noon(shift(monday, 6)))
  };
}

export const formatCalendarDay = (date: string) => dayFormatter.format(noon(date));

export const formatCalendarTimestamp = (value: string) => timestampFormatter.format(new Date(value));

export function formatCalendarSessionTime(start: string, end: string) {
  if (calendarDateKey(start) === calendarDateKey(end)) {
    return `${timeFormatter.format(new Date(start))}–${timeFormatter.format(new Date(end))}`;
  }
  return `${timestampFormatter.format(new Date(start))} bis ${timestampFormatter.format(new Date(end))}`;
}
