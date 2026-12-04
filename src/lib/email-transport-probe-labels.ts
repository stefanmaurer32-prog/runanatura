export const probeLogPath = '/admin/e-mail/versandprotokoll';

export const probeScenarios = {
  accepted: 'Anfrage angenommen',
  throttled: 'Vorübergehend gedrosselt',
  rejected: 'Anfrage abgelehnt',
  timeout: 'Zeitüberschreitung'
} as const;

export const probeResults = {
  accepted: 'Angenommen',
  throttled: 'Gedrosselt',
  rejected: 'Abgelehnt',
  uncertain: 'Unklar'
} as const;

export const probeVersions = { draft: 'Gespeicherter Entwurf', released: 'Freigegebene Fassung' } as const;
