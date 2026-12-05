import { useId, useState } from 'react';
import MediaPicker from '../../../components/MediaPicker';
import { courseMediaUrl, type CourseChapter } from '../../../lib/course-curriculum';
import { courseFileReferences, courseFileTypes, type CourseFileReference } from '../../../lib/course-media-references';
import styles from '../../mitglieder/members.module.css';

function sourceKey({ kind, url }: CourseFileReference) {
  return `${kind}:${url}`;
}

export default function CourseMediaReplacement({ chapters, disabled, onReplace }: {
  chapters: CourseChapter[];
  disabled: boolean;
  onReplace: (source: CourseFileReference, url: string) => void;
}) {
  const sourceId = useId();
  const [selection, setSelection] = useState('');
  const [replacement, setReplacement] = useState({ url: '', label: '' });
  const [notice, setNotice] = useState('');
  const files = courseFileReferences(chapters);
  const source = files.find(file => sourceKey(file) === selection);
  const canReplace = source && !disabled && source.url !== replacement.url && replacement.url.length <= 1400 &&
    courseMediaUrl(replacement.url, courseFileTypes[source.kind].picker);

  if (!files.length) return null;

  return <details className={styles.savedPreview}>
    <summary>Dateiverweise im Entwurf ersetzen</summary>
    <p id="dateiverweise-ersetzen">Wähle eine Datei und ersetze ihre Verweise in allen betroffenen Lektionen dieses Entwurfs.</p>
    <div>
      <label htmlFor={sourceId}>Verwendete Datei</label>
      <select id={sourceId} disabled={disabled} value={source ? selection : ''} onChange={event => {
        setSelection(event.target.value);
        setReplacement({ url: '', label: '' });
        setNotice('');
      }}>
        <option value="">Datei auswählen</option>
        {files.map(file => <option key={sourceKey(file)} value={sourceKey(file)}>
          {courseFileTypes[file.kind].label} · {file.usages.find(usage => usage.label.trim())?.label || 'Unbenannte Datei'}
          {' · '}{file.url.split('/').at(-1)} ({file.usages.length})
        </option>)}
      </select>
    </div>
    {source && <>
      {courseMediaUrl(source.url, courseFileTypes[source.kind].picker) && <p>
        <a href={source.url} target="_blank" rel="noopener noreferrer">Bisherige Datei öffnen</a>
      </p>}
      <p>Betroffene Lektionen und Verweise</p>
      <ul>
        {source.usages.map(usage => <li key={usage.blockId}>
          {usage.chapter || 'Unbenanntes Kapitel'} / {usage.lesson || 'Unbenannte Lektion'}
          {usage.label && ` · ${usage.label}`}
        </li>)}
      </ul>
      {source.kind === 'video' && <p>Prüfe nach dem Austausch, ob die Transkripte zum neuen Video passen.</p>}
      <MediaPicker key={selection} kind={courseFileTypes[source.kind].picker} disabled={disabled}
        value={replacement.url} onChange={(url, item) => setReplacement({ url, label: item?.title || item?.name || '' })} />
      {replacement.url && <p>Gewählte Ersatzdatei <strong>{replacement.label}</strong></p>}
      {source.url === replacement.url && <p>Wähle eine andere Ersatzdatei.</p>}
      <button type="button" className={styles.secondary}
        disabled={!canReplace}
        onClick={() => {
          if (!canReplace) return;
          onReplace(source, replacement.url);
          setNotice(source.usages.length === 1
            ? '1 Verweis ersetzt. Speichere den Entwurf, um die Änderung zu übernehmen.'
            : `${source.usages.length} Verweise ersetzt. Speichere den Entwurf, um die Änderungen zu übernehmen.`);
          setSelection('');
          setReplacement({ url: '', label: '' });
        }}>
        Verweise im Entwurf ersetzen
      </button>
    </>}
    <div role="status">{notice && <p className={styles.notice}>{notice}</p>}</div>
  </details>;
}
