
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createTextSearch } from '../../../lib/search-text';
import { createClient } from '../../../lib/supabase/client';
import { isWebsiteOriginal } from '../../../lib/website-media';

type Media = {
  id: string;
  file_name: string;
  file_path: string;
  file_url: string | null;
  file_type: string | null;
  file_size: number | null;
  alt_text: string | null;
  title: string | null;
  folder: string;
};

type MediaUsage = { id: string; used_by: string[]; stored: boolean };

const buckets = [
  { id: 'cms-media', label: 'Webseitenbilder', public: true },
  { id: 'public-downloads', label: 'Kostenlose Downloads', public: true },
  { id: 'meditations', label: 'Meditationen', public: false },
  { id: 'shop-products', label: 'Digitale Shop-Produkte', public: false },
  { id: 'customer-documents', label: 'Kundendokumente', public: false },
];

const inputStyle = {
  width: '100%',
  padding: '12px',
  border: '1px solid #B6C0A1',
  borderRadius: '10px',
  marginBottom: '15px',
  boxSizing: 'border-box' as const,
};

const cardStyle = {
  background: '#FFFFFF',
  border: '1px solid #B6C0A1',
  borderRadius: '20px',
  padding: '25px',
  marginBottom: '20px',
};

export default function MedienPage() {
  const [supabase] = useState(() => createClient());
  const [media, setMedia] = useState<Media[]>([]);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bucket, setBucket] = useState('cms-media');
  const [filter, setFilter] = useState('all');
  const [fileTypeFilter, setFileTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [altText, setAltText] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [usage, setUsage] = useState<MediaUsage | null>(null);

  async function loadMedia() {
    const entries: Media[] = [];
    const pageSize = 200;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from('cms_media')
        .select('id,file_name,file_path,file_url,file_type,file_size,alt_text,title,folder')
        .order('created_at', { ascending: false })
        .order('file_name')
        .order('id')
        .range(offset, offset + pageSize - 1);

      if (error) {
        setError('Medien konnten nicht geladen werden.');
        return;
      }

      entries.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    setMedia(entries);
  }

  useEffect(() => {
    async function init() {
      try {
        const { data: { user } } =
          await supabase.auth.getUser();

        if (!user) {
          window.location.replace('/admin/login');
          return;
        }

        const { data: role } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();

        if (
          !role ||
          !['admin', 'superadmin'].includes(role.role)
        ) {
          window.location.replace('/admin');
          return;
        }

        setAllowed(true);
        await loadMedia();
      } catch {
        setError('Verbindung fehlgeschlagen.');
      } finally {
        setLoading(false);
      }
    }

    void init();
  }, [supabase]);

  async function uploadFile() {
    setError('');
    setMessage('');

    if (!file) {
      setError('Bitte wähle eine Datei aus.');
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError('Die Datei darf maximal 50 MB gross sein.');
      return;
    }

    const permittedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
      'audio/mpeg',
      'audio/wav',
      'audio/mp4',
      'audio/ogg',
      'video/mp4',
    ];

    if (!permittedTypes.includes(file.type)) {
      setError('Dieser Dateityp wird nicht unterstützt.');
      return;
    }

    setBusy(true);

    try {
      const { data: { user } } =
        await supabase.auth.getUser();

      if (!user) {
        window.location.replace('/admin/login');
        return;
      }

      const safeName = file.name
        .normalize('NFKD')
        .replace(/[^a-zA-Z0-9._-]/g, '_');

      const filePath =
        `${crypto.randomUUID()}-${safeName}`;

      const { error: uploadError } =
        await supabase.storage
          .from(bucket)
          .upload(filePath, file, {
            contentType: file.type,
            upsert: false,
          });

      if (uploadError) {
        setError('Upload fehlgeschlagen: ' + uploadError.message);
        return;
      }

      const selectedBucket = buckets.find(
        (item) => item.id === bucket
      );

      const fileUrl = selectedBucket?.public
        ? supabase.storage
            .from(bucket)
            .getPublicUrl(filePath).data.publicUrl
        : null;

      const { error: dbError } = await supabase
        .from('cms_media')
        .insert({
          file_name: file.name,
          file_path: filePath,
          file_url: fileUrl,
          file_type: file.type,
          file_size: file.size,
          title: title.trim() || file.name,
          alt_text: altText.trim(),
          folder: bucket,
          uploaded_by: user.id,
        });

      if (dbError) {
        const { error: cleanupError } =
          await supabase.storage
            .from(bucket)
            .remove([filePath]);

        setError(
          cleanupError
            ? 'Speichern fehlgeschlagen. Datei im Storage kontrollieren.'
            : 'Datei konnte nicht registriert werden.'
        );

        return;
      }

      setMessage('Datei erfolgreich hochgeladen.');
      setFile(null);
      setTitle('');
      setAltText('');

      const fileInput = document.getElementById(
        'media-upload'
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = '';

      await loadMedia();
    } catch {
      setError('Beim Upload ist ein Fehler aufgetreten.');
    } finally {
      setBusy(false);
    }
  }

  async function saveMedia(item: Media) {
    setError('');
    setMessage('');

    const { error } = await supabase
      .from('cms_media')
      .update({
        title: item.title,
        alt_text: item.alt_text,
      })
      .eq('id', item.id);

    if (error) {
      setError('Änderungen konnten nicht gespeichert werden.');
      return;
    }

    setMessage('Änderungen gespeichert.');
    await loadMedia();
  }

  async function readUsage(item: Media): Promise<MediaUsage> {
    const { data, error } = await supabase.rpc('runa_media_usage', { p_media: item.id });
    if (error || !data || !Array.isArray(data.used_by) || typeof data.stored !== 'boolean') {
      throw new Error('Die Verwendung der Datei konnte gerade nicht geprüft werden.');
    }
    const checked = { id: item.id, used_by: data.used_by as string[], stored: data.stored };
    setUsage(checked);
    return checked;
  }

  async function checkUsage(item: Media) {
    setBusy(true);
    setUsage(null);
    setError('');
    setMessage('');
    try {
      await readUsage(item);
    } catch {
      setError('Die Verwendung der Datei konnte gerade nicht geprüft werden.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteMedia(item: Media) {
    if (
      !window.confirm(
        `Möchtest du "${item.file_name}" wirklich löschen?`
      )
    ) {
      return;
    }

    setError('');
    setMessage('');
    setBusy(true);

    try {
      const current = await readUsage(item);
      if (current.used_by.length) return;

      if (current.stored) {
        const { error: storageError } = await supabase.storage.from(item.folder).remove([item.file_path]);
        const after = await readUsage(item);
        if (after.used_by.length) return;
        if (storageError || after.stored) {
          setError('Die Datei konnte im Speicher gerade nicht gelöscht werden.');
          return;
        }
      }

      const { data, error: dbError } = await supabase
        .from('cms_media')
        .delete()
        .eq('id', item.id)
        .select('id')
        .maybeSingle();

      if (dbError || !data) {
        await readUsage(item);
        setError('Der Eintrag konnte gerade nicht entfernt werden. Prüfe seine Verwendung erneut.');
        return;
      }

      setUsage(null);
      setMessage('Datei erfolgreich gelöscht.');
      await loadMedia();
    } catch {
      setError('Die Datei konnte gerade nicht gelöscht werden.');
    } finally {
      setBusy(false);
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(new URL(url, window.location.origin).href);
      setMessage('Bild-URL wurde kopiert.');
    } catch {
      setError('URL konnte nicht kopiert werden.');
    }
  }

  async function openFile(item: Media) {
    setError('');

    if (item.file_url) {
      window.open(
        item.file_url,
        '_blank',
        'noopener,noreferrer'
      );
      return;
    }

    const { data, error } = await supabase.storage
      .from(item.folder)
      .createSignedUrl(item.file_path, 60);

    if (error || !data) {
      setError('Datei konnte nicht geöffnet werden.');
      return;
    }

    window.location.assign(data.signedUrl);
  }

  function updateLocal(
    id: string,
    key: 'title' | 'alt_text',
    value: string
  ) {
    setMedia((previous) =>
      previous.map((item) =>
        item.id === id
          ? { ...item, [key]: value }
          : item
      )
    );
  }

  function formatSize(size: number | null) {
    if (!size) return '0 KB';

    return size >= 1024 * 1024
      ? `${(size / 1024 / 1024).toFixed(2)} MB`
      : `${(size / 1024).toFixed(1)} KB`;
  }

  const matchesSearch = createTextSearch(search);
  const visibleMedia = media.filter(item =>
    (filter === 'all' || (filter === 'originals' ? isWebsiteOriginal(item) : item.folder === filter)) &&
    (fileTypeFilter === 'all' || (fileTypeFilter === 'pdf'
      ? item.file_type === 'application/pdf'
      : item.file_type?.startsWith(`${fileTypeFilter}/`))) &&
    matchesSearch(`${item.title ?? ''} ${item.file_name} ${item.alt_text ?? ''}`)
  );

  if (loading) {
    return <p>Medienbibliothek wird geladen ...</p>;
  }

  if (!allowed) {
    return <p>{error || 'Kein Zugriff.'}</p>;
  }

  return (
    <section
      style={{
        maxWidth: '1200px',
        margin: '30px auto',
        padding: '20px',
        color: '#293C20',
      }}
    >
      <Link href="/admin">
        ← Zurück zur Administration
      </Link>

      <h1>Medienbibliothek</h1>

      <p>
        Verwalte Bilder, Dokumente, Meditationen
        und digitale Produkte.
      </p>

      {message && (
        <div
          role="status"
          style={{
            background: '#E5E9D8',
            padding: '15px',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            background: '#FCE8E8',
            color: '#A33B3B',
            padding: '15px',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          {error}
        </div>
      )}

      <div style={cardStyle}>
        <h2>Neue Datei hochladen</h2>

        <label>Speicherbereich</label>

        <select
          value={bucket}
          onChange={(e) => setBucket(e.target.value)}
          style={inputStyle}
          disabled={busy}
        >
          {buckets.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
              {item.public ? ' – Öffentlich' : ' – Privat'}
            </option>
          ))}
        </select>

        <label>Datei auswählen</label>

        <input
          id="media-upload"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.mp3,.wav,.m4a,.ogg,.mp4"
          onChange={(e) =>
            setFile(e.target.files?.[0] || null)
          }
          style={inputStyle}
          disabled={busy}
        />

        <label>Titel</label>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titel der Datei"
          style={inputStyle}
          disabled={busy}
        />

        <label>Bildbeschreibung / Alt-Text</label>

        <input
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="Beschreibung für Google und Barrierefreiheit"
          style={inputStyle}
          disabled={busy}
        />

        <button
          className="btn"
          type="button"
          onClick={uploadFile}
          disabled={busy || !file}
        >
          {busy ? 'Bitte warten ...' : '+ Datei hochladen'}
        </button>

        <p style={{ fontSize: '12px' }}>
          Maximale Dateigrösse: 50 MB
        </p>
      </div>

      <h2>Meine Medien ({visibleMedia.length})</h2>
      <label>
        Medien suchen
        <input type="search" value={search} onChange={event => setSearch(event.target.value)}
          placeholder="Titel, Dateiname oder Bildbeschreibung" style={inputStyle} />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0 15px' }}>
        <div>
          <label htmlFor="media-area-filter">Ablagebereich</label>
          <select id="media-area-filter" value={filter} onChange={event => setFilter(event.target.value)} style={inputStyle}>
            <option value="all">Alle Ablagebereiche</option>
            <option value="originals">Website-Originale</option>
            {buckets.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="media-type-filter">Dateityp</label>
          <select id="media-type-filter" value={fileTypeFilter} onChange={event => setFileTypeFilter(event.target.value)} style={inputStyle}>
            <option value="all">Alle Dateitypen</option>
            <option value="image">Bilder</option>
            <option value="pdf">PDFs</option>
            <option value="video">Videos</option>
            <option value="audio">Audio</option>
          </select>
        </div>
      </div>

      {visibleMedia.length === 0 && (
        <p style={cardStyle} role="status">
          {search.trim() || filter !== 'all' || fileTypeFilter !== 'all'
            ? 'Keine Dateien passen zur Suche und den Filtern.'
            : 'Noch keine Dateien vorhanden.'}
        </p>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: '20px',
        }}
      >
        {visibleMedia.map((item) => (
          <article key={item.id} style={cardStyle}>
            {item.file_type?.startsWith('image/') &&
            item.file_url ? (
              <img
                src={item.file_url}
                alt={item.alt_text || item.file_name}
                loading="lazy"
                style={{
                  width: '100%',
                  height: '180px',
                  objectFit: 'contain',
                  borderRadius: '12px',
                  background: '#F6F4E7',
                }}
              />
            ) : (
              <div
                style={{
                  height: '150px',
                  background: '#E5E9D8',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '45px',
                }}
              >
                {item.file_type?.startsWith('audio/')
                  ? '🎧'
                  : item.file_type?.startsWith('video/')
                  ? '🎬'
                  : '📄'}
              </div>
            )}

            <h3 style={{ overflowWrap: 'anywhere' }}>
              {item.title || item.file_name}
            </h3>

            <p style={{ fontSize: '12px' }}>
              {item.file_name} · {formatSize(item.file_size)} ·{' '}
              {isWebsiteOriginal(item) ? 'Website-Original' : item.file_url ? 'Öffentlich' : 'Geschützt'}
            </p>

            <label>Titel</label>

            <input
              value={item.title || ''}
              onChange={(e) =>
                updateLocal(
                  item.id,
                  'title',
                  e.target.value
                )
              }
              style={inputStyle}
            />

            <label>Bildbeschreibung</label>

            <input
              value={item.alt_text || ''}
              onChange={(e) =>
                updateLocal(
                  item.id,
                  'alt_text',
                  e.target.value
                )
              }
              style={inputStyle}
            />

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <button
                className="btn"
                onClick={() => saveMedia(item)}
                disabled={busy}
              >
                Speichern
              </button>

              <button
                onClick={() => openFile(item)}
                disabled={busy}
              >
                Öffnen
              </button>

              {item.file_url && (
                <button
                  onClick={() => copyUrl(item.file_url!)}
                >
                  URL kopieren
                </button>
              )}

              <button type="button" onClick={() => checkUsage(item)} disabled={busy}>
                Verwendung prüfen
              </button>
              {usage?.id === item.id && usage.used_by.length === 0 && <button
                type="button"
                onClick={() => deleteMedia(item)}
                disabled={busy}
                style={{
                  color: '#A33B3B',
                  background: 'transparent',
                  border: '1px solid #A33B3B',
                  borderRadius: '20px',
                  padding: '10px 15px',
                  cursor: 'pointer',
                }}
              >
                Datei löschen
              </button>}
            </div>
            {usage?.id === item.id && (
              <div role="status">
                {usage.used_by.length > 0 ? <>
                  <p>Die Datei wird hier verwendet und ist vor dem Löschen geschützt.</p>
                  <ul>{usage.used_by.map(source => <li key={source}>{source}</li>)}</ul>
                </> : <p>Keine Verwendung gefunden. Die Datei kann gelöscht werden.</p>}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
