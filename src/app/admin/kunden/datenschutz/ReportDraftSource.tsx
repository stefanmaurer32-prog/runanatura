'use client';

import { useState, useTransition } from 'react';
import { loadPrivacyReportSourcePage } from './actions';

const labels = {
  bookings: { heading: 'Buchungsdaten', plural: 'Buchungen', singular: 'Buchung' },
  compass: { heading: 'Kompass-Auswertungen', plural: 'Kompass-Auswertungen', singular: 'Kompass-Auswertung' },
  playlists: { heading: 'Audiothek-Wiedergabelisten', plural: 'Wiedergabelisten', singular: 'Wiedergabeliste' },
  audio: { heading: 'Hörfortschritte und Favoriten', plural: 'Audiothek-Einträge', singular: 'Audiothek-Eintrag' },
  lessonNotes: { heading: 'Private Lektionsnotizen', plural: 'Lektionsnotizen', singular: 'Lektionsnotiz' },
  lessons: { heading: 'Abgeschlossene Lektionen', plural: 'Lektionen', singular: 'Lektion' },
  memberships: { heading: 'Mitgliedschaften', plural: 'Mitgliedschaften', singular: 'Mitgliedschaft' },
  orders: { heading: 'Digitale Bestellungen', plural: 'Bestellungen', singular: 'Bestellung' },
};

export default function ReportDraftSource({ caseId, source, items, count, text, onChange, saving }: {
  caseId: string;
  source: keyof typeof labels;
  items: { title: string; text: string }[];
  count?: number;
  text: string;
  onChange: (text: string) => void;
  saving: boolean;
}) {
  const label = labels[source];
  const [visible, setVisible] = useState(items);
  const [hasMore, setHasMore] = useState(items.length === 25 && (count == null || count > 25));
  const [loading, startLoading] = useTransition();
  const [error, setError] = useState(false);

  function loadMore() {
    setError(false);
    startLoading(async () => {
      try {
        const page = await loadPrivacyReportSourcePage(caseId, source, visible.length);
        if (!page) {
          setError(true);
          return;
        }
        setVisible(current => [...current, ...page]);
        setHasMore(page.length === 25 && (count == null || count > visible.length + page.length));
      } catch {
        setError(true);
      }
    });
  }

  if (!visible.length) return null;
  return <details>
    <summary>{label.heading} prüfen und übernehmen</summary>
    {typeof count === 'number' && <p>{visible.length} von {count} {label.plural} geladen.</p>}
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
    {hasMore && <button type="button" className="btn" disabled={loading}
      onClick={loadMore}>{loading ? `${label.plural} werden geladen …` : `Weitere ${label.plural} laden`}</button>}
    {error && <p role="alert">Weitere {label.plural} konnten nicht geladen werden.</p>}
  </details>;
}
