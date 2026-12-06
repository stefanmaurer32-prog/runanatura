'use client';

import { useState, useTransition } from 'react';
import { coursePageMediaLabels, type CourseMediaReviewScope } from '../../../lib/course-media-references';
import type { checkCourseMedia } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { courseEditorAnchor, coursePageMediaAnchor } from './course-editor-anchors';
import { CourseMediaReplacementLink } from './CourseMediaReplacement';
import { inspectCourseMedia } from './actions';

export default function CourseMediaReviewPanel({ slug, version, draftRevision, initialResult }: {
  slug: string;
  version?: CourseMediaReviewScope;
  draftRevision?: number;
  initialResult?: Awaited<ReturnType<typeof checkCourseMedia>> | null;
}) {
  const [result, setResult] = useState<typeof initialResult | 'entwurf-geaendert'>(initialResult);
  const [pending, startReview] = useTransition();
  const path = `/admin/kursmaterial/${slug}`;
  const anchor = version ? `medienpruefung-${version.kind}` : 'medienpruefung';
  const heading = version?.kind === 'planung' ? 'Medienprüfung der eingeplanten Fassung'
    : version?.kind === 'verlauf' ? 'Medienprüfung dieser Fassung'
      : version?.kind === 'veroeffentlicht' ? 'Medienprüfung der veröffentlichten Fassung' : 'Medienprüfung des Entwurfs';

  return <section id={anchor} aria-labelledby={`${anchor}-titel`}>
    <h3 id={`${anchor}-titel`}>{heading}</h3>
    <p>Prüfe die Dateiverweise der Kursseite und Lektionen auf Einträge in der Medienbibliothek.</p>
    <p><button type="button" className={styles.secondary} disabled={pending} onClick={() => {
      startReview(async () => {
        try {
          setResult(await inspectCourseMedia(slug, version, draftRevision));
        } catch {
          setResult(null);
        }
      });
    }}>{result === undefined ? 'Dateiverweise prüfen' : 'Dateiverweise erneut prüfen'}</button></p>
    {pending && <p role="status">Dateiverweise werden geprüft …</p>}
    {result === null && <p role="alert">Die Medienprüfung konnte gerade nicht abgeschlossen werden.</p>}
    {result === 'entwurf-geaendert' && <p role="alert">
      Der gespeicherte Entwurf wurde geändert. Sichere deine Eingaben und lade die aktuelle Fassung, bevor du die Medien erneut prüfst.
    </p>}
    {result && result !== 'entwurf-geaendert' && (result.checked === 0 ? <p>Diese Fassung enthält keine Dateiverweise auf die Medienbibliothek.</p>
      : result.missing.length === 0 ? <p role="status">Alle geprüften Dateien sind in der Medienbibliothek registriert ({result.checked}).</p>
      : <>
        <p role="status">{result.missing.length} von {result.checked} Dateiverweisen fehlen in der Medienbibliothek.</p>
        {!version && <p><a href="#dateiverweise-ersetzen">Dateiverweise im Entwurf ersetzen</a></p>}
        <ul>{result.missing.map(file => {
          const label = file.usages[0]?.label ?? file.pageFields.map(field => coursePageMediaLabels[field]).join(', ');
          return <li key={`${file.type}:${file.url}`}>
            <strong>{file.type} · {label}</strong>{' '}
            {!version && <CourseMediaReplacementLink kind={file.kind} url={file.url} label={label} />}
            <ul>
              {file.pageFields.map(field => <li key={field}>
                {version ? `Kursseite · ${coursePageMediaLabels[field]}`
                  : <a href={`#${coursePageMediaAnchor(field)}`}>{coursePageMediaLabels[field]} der Kursseite bearbeiten</a>}
              </li>)}
              {file.usages.map(usage => {
                const lessonQuery = new URLSearchParams({ lektion: usage.lessonId, medien: version?.kind ?? 'entwurf' });
                if (version?.kind === 'veroeffentlicht') lessonQuery.set('quelle', 'veroeffentlicht');
                else if (version) lessonQuery.set('fassung', String(version.id));
                return <li key={usage.blockId}>
                  <a href={`${path}/lernvorschau?${lessonQuery}`}>{usage.chapter} · {usage.lesson}</a> · {usage.label}
                  {!version && <>{' · '}<a href={`#${courseEditorAnchor('block', usage.blockId)}`}>Im Editor öffnen</a></>}
                </li>;
              })}
            </ul>
          </li>;
        })}</ul>
      </>)}
  </section>;
}
