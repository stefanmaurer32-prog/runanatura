const dates = [
  ['starts_on', 'Gültig ab'],
  ['expires_on', 'Gültig bis'],
  ['revoked_on', 'Widerrufen am'],
] as const;

export function privacyReportMemberships(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const membership = entry as Record<string, unknown>;
    const name = typeof membership.package_name === 'string' ? membership.package_name.replace(/\s+/g, ' ').trim() : '';
    const title = name ? `Mitgliedschaft · ${name}` : 'Mitgliedschaft';
    const lines = [
      title,
      typeof membership.package_id === 'string' && `Paketreferenz: ${membership.package_id}`,
      typeof membership.email === 'string' && membership.email && `Erfasste E-Mail: ${membership.email}`,
      ...dates.flatMap(([key, label]) => {
        const value = membership[key];
        return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? [`${label}: ${value.split('-').reverse().join('.')}`] : [];
      }),
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
