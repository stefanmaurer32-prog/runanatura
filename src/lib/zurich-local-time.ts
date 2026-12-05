const timestampFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export function formatZurichLocalTime(value: string) {
  return timestampFormatter.format(new Date(value)).replace(' ', 'T');
}

const zoneFormatter = new Intl.DateTimeFormat('de-CH', {
  timeZone: 'Europe/Zurich', hour: '2-digit', timeZoneName: 'short'
});

export function formatZurichTimeZone(value: string) {
  return zoneFormatter.formatToParts(new Date(value)).find(part => part.type === 'timeZoneName')?.value;
}

export function readZurichLocalTimeInput(value: unknown) {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ':00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value ? value : null;
}

export function zurichLocalTimeInstants(value: unknown) {
  const input = readZurichLocalTimeInput(value);
  if (!input) return [];
  const local = Date.parse(input + ':00Z');
  return [2, 1].map(offset => new Date(local - offset * 3600000).toISOString())
    .filter(utc => formatZurichLocalTime(utc) === input);
}

export function parseZurichLocalTime(value: FormDataEntryValue | null) {
  if (value === null || value === '') return null;
  return zurichLocalTimeInstants(value)[0];
}
