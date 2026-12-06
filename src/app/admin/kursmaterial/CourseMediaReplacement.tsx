'use client';

import { useEffect, useId, useRef, useState } from 'react';
import MediaPicker from '../../../components/MediaPicker';
import { courseMediaUrl, type CourseChapter } from '../../../lib/course-curriculum';
import type { CourseDetails } from '../../../lib/course-details';
import { courseAudioReferences, courseDraftFileReferences, courseFileTypes, courseImageReplacementConflicts, courseLibraryImageUrl, coursePageMediaLabels, type CourseMediaReference } from '../../../lib/course-media-references';
import { isAudioId } from '../../../lib/meditation-format';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import CourseAudioSelector from './CourseAudioSelector';

function sourceKey(source: CourseMediaReference) {
  return `${source.kind}:${source.kind === 'audio' ? source.audioId : source.url}`;
}

const replacementAnchor = 'dateiverweise-ersetzen';
const replacementRequest = 'runa-course-media-replacement';

export function CourseMediaReplacementLink({ kind, url, label }: {
  kind: keyof typeof courseFileTypes; url: string; label: string;
}) {
  return <a href={`#${replacementAnchor}`} aria-label={`Verweis für «${label}» ersetzen`} onClick={event => {
    if (event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      window.dispatchEvent(new CustomEvent(replacementRequest, { detail: `${kind}:${url}` }));
    }
  }}>Verweis ersetzen</a>;
}

export default function CourseMediaReplacement({ chapters, coursePage, disabled, onReplace, audioChoices }: {
  chapters: CourseChapter[];
  coursePage: CourseDetails;
  disabled: boolean;
  audioChoices: CourseAudioChoice[] | null;
  onReplace: (source: CourseMediaReference, replacement: string) => void;
}) {
  const sourceId = useId();
  const panel = useRef<HTMLDetailsElement>(null);
  const [selection, setSelection] = useState('');
  const [showRequest, setShowRequest] = useState(false);
  const [replacement, setReplacement] = useState({ value: '', label: '' });
  const [notice, setNotice] = useState('');
  const audio = courseAudioReferences(chapters);
  const sources = [...courseDraftFileReferences(chapters, coursePage), ...audio];
  const choices = new Map(audioChoices?.map(choice => [choice.id, choice]));
  const source = sources.find(file => sourceKey(file) === selection);
  const pageFields = source && source.kind !== 'audio' ? source.pageFields : [];
  const original = source?.kind === 'audio' ? source.audioId : source?.url;
  const sameFile = original === replacement.value || (source?.kind === 'image' && courseLibraryImageUrl(replacement.value) === source.url);
  const imageConflict = source?.kind === 'image' && replacement.value && !sameFile
    && courseImageReplacementConflicts(chapters, source.url, replacement.value);
  const canReplace = source && !disabled && !sameFile && !imageConflict && (source.kind === 'audio'
    ? isAudioId(replacement.value) && choices.has(replacement.value)
    : replacement.value.length <= 1400 && courseMediaUrl(replacement.value, courseFileTypes[source.kind].picker));

  useEffect(() => {
    function selectRequestedFile(event: Event) {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return;
      setSelection(event.detail);
      setReplacement({ value: '', label: '' });
      setNotice('');
      setShowRequest(true);
    }
    window.addEventListener(replacementRequest, selectRequestedFile);
    return () => window.removeEventListener(replacementRequest, selectRequestedFile);
  }, []);

  useEffect(() => {
    if (!showRequest || !panel.current) return;
    const details = panel.current;
    details.open = true;
    const focusTarget = details.querySelector<HTMLElement>('select:not(:disabled)') ?? details.querySelector('summary');
    focusTarget?.focus({ preventScroll: true });
    details.scrollIntoView({ block: 'start' });
    setShowRequest(false);
  }, [showRequest]);

  if (!sources.length && !selection) return null;

  return <details ref={panel} className={styles.savedPreview}>
    <summary>{audio.length ? 'Datei- und Meditationsverweise' : 'Dateiverweise im Entwurf ersetzen'}</summary>
    {sources.length > 0 && <><p id={replacementAnchor}>{audio.length
      ? 'Wähle eine Datei oder Meditation und ersetze ihre Verweise im gesamten Entwurf.'
      : 'Wähle eine Datei und ersetze ihre Verweise auf der Kursseite und in den Lektionen dieses Entwurfs.'}</p>
    <div className={styles.courseAudioSelect}>
      <label htmlFor={sourceId}>{audio.length ? 'Verwendete Datei oder Meditation' : 'Verwendete Datei'}</label>
      <select id={sourceId} disabled={disabled} value={source ? selection : ''} onChange={event => {
        setSelection(event.target.value);
        setReplacement({ value: '', label: '' });
        setNotice('');
      }}>
        <option value="">{audio.length ? 'Verweis auswählen' : 'Datei auswählen'}</option>
        {sources.map(item => <option key={sourceKey(item)} value={sourceKey(item)}>
          {item.kind === 'audio'
            ? `Meditation · ${choices.get(item.audioId)?.title ?? (item.usages.find(usage => usage.label.trim())?.label || 'Bisherige Meditation')}`
            : `${courseFileTypes[item.kind].label} · ${item.usages.find(usage => usage.label.trim())?.label
              || item.pageFields.map(field => coursePageMediaLabels[field]).join(', ') || 'Unbenannte Datei'} · ${item.url.split('/').at(-1)}`}
          {' '}({item.usages.length + (item.kind === 'audio' ? 0 : item.pageFields.length)})
        </option>)}
      </select>
    </div></>}
    {selection && !source && <p role="status">Dieser Dateiverweis ist im aktuellen Entwurf nicht mehr vorhanden.</p>}
    {source && <>
      {source.kind !== 'audio' && courseMediaUrl(source.url, courseFileTypes[source.kind].picker) && <p>
        <a href={source.url} target="_blank" rel="noopener noreferrer">Bisherige Datei öffnen</a>
      </p>}
      <p>Betroffene Stellen im Entwurf</p>
      <ul>
        {pageFields.map(field => <li key={field}>Kursseite · {coursePageMediaLabels[field]}</li>)}
        {source.usages.map(usage => <li key={usage.blockId}>
          {usage.chapter || 'Unbenanntes Kapitel'} / {usage.lesson || 'Unbenannte Lektion'}
          {usage.label && ` · ${usage.label}`}
        </li>)}
      </ul>
      {source.kind === 'audio' && <p>Bei der nächsten Veröffentlichung gelten die betroffenen Lektionen als überarbeitet. Teilnehmende schliessen sie in der neuen Fassung erneut ab.</p>}
      {source.kind === 'video' && <p>Prüfe nach dem Austausch, ob die Transkripte zum neuen Video passen.</p>}
      {source.kind === 'audio'
        ? <CourseAudioSelector key={selection} choices={audioChoices} disabled={disabled} replacement value={replacement.value}
          onChange={value => setReplacement({ value, label: choices.get(value)?.title ?? '' })} />
        : <MediaPicker key={selection} kind={courseFileTypes[source.kind].picker} disabled={disabled}
          value={replacement.value} onChange={(url, item) => setReplacement({ value: url, label: item?.title || item?.name || '' })} />}
      {replacement.value && <p>Gewählter Ersatz <strong>{replacement.label}</strong></p>}
      {sameFile && <p>{source.kind === 'audio' ? 'Wähle eine andere Meditation.' : 'Wähle eine andere Ersatzdatei.'}</p>}
      {imageConflict && <p role="status">Nach dem Austausch wäre das Ersatzbild in mindestens einer Galerie mehrfach vorhanden. Passe die betreffende Galerie einzeln an oder wähle ein anderes Bild.</p>}
      <button type="button" className={styles.secondary}
        disabled={!canReplace}
        onClick={() => {
          if (!canReplace) return;
          onReplace(source, replacement.value);
          const count = source.usages.length + pageFields.length;
          setNotice(count === 1
            ? '1 Verweis ersetzt. Speichere den Entwurf, um die Änderung zu übernehmen.'
            : `${count} Verweise ersetzt. Speichere den Entwurf, um die Änderungen zu übernehmen.`);
          setSelection('');
          setReplacement({ value: '', label: '' });
        }}>
        Verweise im Entwurf ersetzen
      </button>
    </>}
    <div role="status">{notice && <p className={styles.notice}>{notice}</p>}</div>
  </details>;
}
