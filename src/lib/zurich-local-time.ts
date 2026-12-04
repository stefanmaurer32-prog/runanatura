const timestampFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export function formatZurichLocalTime(value: string) {
  return timestampFormatter.format(new Date(value)).replace(' ', 'T');
}

export function parseZurichLocalTime(value: FormDataEntryValue | null) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const local = Date.parse(value + ':00Z');
  if (!Number.isFinite(local)) return undefined;

  for (const offset of [2, 1]) {
    const utc = new Date(local - offset * 3600000).toISOString();
    if (formatZurichLocalTime(utc) === value) return utc;
  }
  return undefined;
}
