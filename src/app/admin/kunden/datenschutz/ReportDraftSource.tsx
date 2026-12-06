'use client';

import { useState, useTransition } from 'react';
import { loadPrivacyReportSourcePage } from './actions';

const labels = {
  bookings: { heading: 'Buchungsdaten', plural: 'Buchungen', singular: 'Buchung' },
  registration: { heading: 'Bestätigungen bei der Registrierung', plural: 'Registrierungsbestätigungen', singular: 'Registrierungsbestätigung' },
  workbook: { heading: 'Arbeitsbuchantworten', plural: 'Arbeitsbuchantworten', singular: 'Arbeitsbuchantwort' },
  achievements: { heading: 'Teilnahmebestätigungen und Auszeichnungen', plural: 'Bestätigungen und Auszeichnungen', singular: 'Eintrag' },
  forum: { heading: 'Forumbeiträge und Antworten', plural: 'Forumeinträge', singular: 'Forumeintrag' },
  development: { heading: 'Entwicklungsplan', plural: 'Entwicklungsdaten', singular: 'Eintrag' },
  journal: { heading: 'Entwicklungstagebuch', plural: 'Tagebucheinträge', singular: 'Tagebucheintrag' },
  compass: { heading: 'Kompass-Auswertungen', plural: 'Kompass-Auswertungen', singular: 'Kompass-Auswertung' },
  playlists: { heading: 'Audiothek-Wiedergabelisten', plural: 'Wiedergabelisten', singular: 'Wiedergabeliste' },
  audio: { heading: 'Hörfortschritte und Favoriten', plural: 'Audiothek-Einträge', singular: 'Audiothek-Eintrag' },
  lessonNotes: { heading: 'Private Lektionsnotizen', plural: 'Lektionsnotizen', singular: 'Lektionsnotiz' },
  lessons: { heading: 'Abgeschlossene Lektionen', plural: 'Lektionen', singular: 'Lektion' },
  memberships: { heading: 'Mitgliedschaften', plural: 'Mitgliedschaften', singular: 'Mitgliedschaft' },
  orders: { heading: 'Digitale Bestellungen', plural: 'Bestellungen', singular: 'Bestellung' },
};

export default function ReportDraftSource({ caseId, source, items, count, text, onChange, saving, loadOnRequest = false, verifyMatch = false }: {
  caseId: string;
  source: keyof typeof labels;
  items: { title: string; text: string }[];
  count?: number;
  text: string;
  onChange: (text: string) => void;
  saving: boolean;
  loadOnRequest?: boolean;
  verifyMatch?: boolean;
}) {
  const label = labels[source];
  const [visible, setVisible] = useState(items);
  const [requested, setRequested] = useState(!loadOnRequest);
  const [hasMore, setHasMore] = useState(items.length === 25 && (count == null || count > 25));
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

  if (!visible.length && !loadOnRequest) return null;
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
