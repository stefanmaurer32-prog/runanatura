export function privacyReportOutline({
  reference, date, requestType, noRecords = false,
}: {
  reference: string | number;
  date: string;
  requestType: string;
  noRecords?: boolean;
}) {
  const header = [
    'Runa Natura',
    'Datenschutzbericht – Entwurf',
    `Vorgang ${reference}`,
    `Entwurfsdatum: ${date}`,
    `Art des Begehrens: ${requestType}`,
  ];

  const findings = noRecords
    ? '[Nach Prüfung ergänzen, welche Quellen abgeglichen wurden und ob Personendaten gefunden wurden.]'
    : '[Die tatsächlich bearbeiteten Personendaten und ihre Bearbeitungszwecke aufführen.]';

  return [
    header.join('\n'),
    'Verantwortliche Stelle und Kontakt\n[Namen und Kontaktangaben ergänzen.]',
    `Ergebnis der Prüfung\n${findings}`,
    'Datenherkunft\n[Verfügbare Herkunftsangaben ergänzen.]',
    'Aufbewahrung\n[Aufbewahrungsdauer oder Kriterien ergänzen.]',
    'Empfänger und Bekanntgabe ins Ausland\n[Empfänger oder Kategorien und gegebenenfalls Angaben zur Bekanntgabe ins Ausland ergänzen.]',
    'Automatisierte Einzelentscheidungen\n[Wenn zutreffend, Angaben zur Entscheidung und ihrer Logik ergänzen.]',
    'Weitere Datenschutzrechte und Kontakt\n[Hinweise für die antragstellende Person ergänzen.]',
  ].join('\n\n');
}
