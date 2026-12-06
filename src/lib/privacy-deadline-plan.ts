const reminders = [
  { offset: -14, label: '14 Tage vor Fristablauf' },
  { offset: -7, label: '7 Tage vor Fristablauf' },
  { offset: -3, label: '3 Tage vor Fristablauf' },
  { offset: -1, label: '1 Tag vor Fristablauf' },
  { offset: 0, label: 'Letzter Tag der Bearbeitungsfrist' },
  { offset: 1, label: 'Beginn der Fristüberschreitung' },
] as const;

export function privacyDeadlinePlan(receivedOn: string, dueOn: string, today: string) {
  const due = new Date(`${dueOn}T00:00:00Z`);
  if (!Number.isFinite(due.getTime())) return [];
  return reminders.map(({ offset, label }) => {
    const date = new Date(due.getTime());
    // These are calendar dates, so daylight-saving transitions must not shift the day.
    date.setUTCDate(date.getUTCDate() + offset);
    const on = date.toISOString().slice(0, 10);
    const status: 'before_receipt' | 'past' | 'today' | 'upcoming' = on < receivedOn ? 'before_receipt' : on < today ? 'past' : on === today ? 'today' : 'upcoming';
    return { on, offset, label, status };
  });
}

export function suggestedPrivacyDeadline(receivedOn: string) {
  if (!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(receivedOn)) return '';
  const date = new Date(`${receivedOn}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== receivedOn) return '';
  date.setUTCDate(date.getUTCDate() + 30);
  return date.getUTCFullYear() <= 9999 ? date.toISOString().slice(0, 10) : '';
}
