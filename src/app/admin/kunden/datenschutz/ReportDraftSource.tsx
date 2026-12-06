'use client';

import { useState, useTransition } from 'react';
import { loadPrivacyReportSourcePage } from './actions';

const labels = {
  request: { heading: 'Angaben aus dem Begehren', plural: 'Angaben aus dem Begehren', singular: 'Angaben aus dem Begehren' },
  profile: { heading: 'Profil- und Kontodaten', plural: 'Profil- und Kontodaten', singular: 'Profil- und Kontodaten' },
  bookings: { heading: 'Buchungsdaten', plural: 'Buchungen', singular: 'Buchung' },
  ratings: { heading: 'Bewertungen der Lernwelt', plural: 'Lernwelt-Bewertungen', singular: 'Bewertung' },
  registration: { heading: 'Bestätigungen bei der Registrierung', plural: 'Registrierungsbestätigungen', singular: 'Registrierungsbestätigung' },
  workbook: { heading: 'Arbeitsbuchantworten', plural: 'Arbeitsbuchantworten', singular: 'Arbeitsbuchantwort' },
  achievements: { heading: 'Teilnahmebestätigungen und Auszeichnungen', plural: 'Bestätigungen und Auszeichnungen', singular: 'Eintrag' },
  forum: { heading: 'Forumbeiträge und Antworten', plural: 'Forumeinträge', singular: 'Forumeintrag' },
  development: { heading: 'Entwicklungsplan', plural: 'Entwicklungsdaten', singular: 'Eintrag' },
  journal: { heading: 'Entwicklungstagebuch', plural: 'Tagebucheinträge', singular: 'Tagebucheintrag' },
  compass: { heading: 'Kompass-Auswertungen', plural: 'Kompass-Auswertungen', singular: 'Kompass-Auswertung' },
  playlists: { heading: 'Audiothek-Wiedergabelisten', plural: 'Wiedergabelisten', singular: 'Wiedergabeliste' },
  meditationCompletions: { heading: 'Abgeschlossene Meditationen', plural: 'Meditationsabschlüsse', singular: 'Meditationsabschluss' },
  audio: { heading: 'Hörfortschritte und Favoriten', plural: 'Audiothek-Einträge', singular: 'Audiothek-Eintrag' },
  lessonNotes: { heading: 'Private Lektionsnotizen', plural: 'Lektionsnotizen', singular: 'Lektionsnotiz' },
  lessons: { heading: 'Abgeschlossene Lektionen', plural: 'Lektionen', singular: 'Lektion' },
  memberships: { heading: 'Mitgliedschaften', plural: 'Mitgliedschaften', singular: 'Mitgliedschaft' },
  orders: { heading: 'Digitale Bestellungen', plural: 'Bestellungen', singular: 'Bestellung' },
};

export type ReportSourceSelection = { source: keyof typeof labels; count?: number; verifyMatch?: boolean };

export default function ReportDraftSource({ caseId, source, count, text, onChange, saving, verifyMatch = false }: ReportSourceSelection & {
  caseId: string;
  text: string;
  onChange: (text: string) => void;
  saving: boolean;
}) {
  const label = labels[source];
  const [visible, setVisible] = useState<{ title: string; text: string }[]>([]);
  const [requested, setRequested] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loading, startLoading] = useTransition();
  const [error, setError] = useState(false);
  const [confirmedMatches, setConfirmedMatches] = useState<string[]>([]);

  function loadMore() {
    setError(false);
    startLoading(async () => {
      try {
        const page = await loadPrivacyReportSourcePage(caseId, source, visible.length);
        if (!page) {
          setError(true);
          return;
        }
        setRequested(true);
        setVisible(current => [...current, ...page]);
        setHasMore(page.length === 25 && (count == null || count > visible.length + page.length));
      } catch {
        setError(true);
      }
    });
  }

  return <details>
    <summary>{verifyMatch ? `Mögliche ${label.plural} über E-Mail prüfen` : `${label.heading} prüfen und übernehmen`}</summary>
    {verifyMatch && <p>Die E-Mail-Adresse stimmt überein. Prüfe für jeden Treffer separat, ob er zur antragstellenden Person gehört.</p>}
    {requested && !visible.length && <p>Keine Einträge gefunden.</p>}
    {requested && typeof count === 'number' && visible.length > 0 && <p>{visible.length} von {count} {label.plural} geladen.</p>}
    <ul>{visible.map((item, index) => {
      const nextText = [text.trimEnd(), item.text].filter(Boolean).join('\n\n');
      return <li key={index}>
        <details><summary>{item.title}</summary>
          <p style={{ whiteSpace: 'pre-wrap' }}>{item.text}</p>
          <button type="button" className="btn"
            disabled={saving || text.includes(item.text) || nextText.length > 24000}
            onClick={() => onChange(nextText)}>{label.singular} an Entwurf anhängen</button>
        </details>
      </li>;
    })}</ul>
    {(!requested || hasMore) && <button type="button" className="btn" disabled={loading}
      onClick={loadMore}>{loading ? `${label.plural} werden geladen …` : requested ? `Weitere ${label.plural} laden` : `${label.plural} laden`}</button>}
    {error && <p role="alert">{label.plural} konnten nicht geladen werden.</p>}
  </details>;
}
