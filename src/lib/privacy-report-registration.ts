const dateTime = new Intl.DateTimeFormat('de-CH', {
  timeZone: 'Europe/Zurich', dateStyle: 'medium', timeStyle: 'long',
});

function displayTime(value: unknown) {
  if (typeof value !== 'string') return '';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? dateTime.format(parsed) : '';
}

function documentText(title: unknown, version: unknown, id: unknown) {
  return [
    typeof title === 'string' && title,
    (typeof version === 'string' || typeof version === 'number') && `Version ${version}`,
    typeof id === 'string' && `Referenz ${id}`,
  ].filter(Boolean).join(' · ');
}

export function privacyReportRegistration(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    const title = 'Bestätigung bei der Registrierung';
    const accepted = displayTime(item.accepted_at);
    const activated = displayTime(item.activated_at);
    const terms = documentText(item.terms_title, item.terms_version, item.terms_document_id);
    const privacy = documentText(item.privacy_title, item.privacy_version, item.privacy_document_id);
    const lines = [
      title,
      typeof item.email === 'string' && `E-Mail bei der Registrierung: ${item.email}`,
      accepted && `Bestätigt am: ${accepted}`,
      activated && `Konto aktiviert am: ${activated}`,
      terms && `AGB: ${terms}`,
      privacy && `Datenschutzerklärung: ${privacy}`,
    ];
    return [{ title, text: lines.filter(Boolean).join('\n') }];
  });
}
