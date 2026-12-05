
'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { courseMediaUrl } from '../lib/course-curriculum';
import { createTextSearch } from '../lib/search-text';
import { createClient } from '../lib/supabase/client';
import { isWebsiteOriginal } from '../lib/website-media';

type MediaItem = {
  id: string;
  name: string;
  title?: string | null;
  url: string;
  source: 'original' | 'library';
};

type SelectedMedia = Pick<MediaItem, 'url' | 'name' | 'title'>;

type MediaPickerProps = { disabled?: boolean } & ({
  kind?: 'image' | 'pdf' | 'video';
  value: string;
  onChange: (url: string, item?: Omit<SelectedMedia, 'url'>) => void;
  multiple?: never;
} | {
  kind: 'pdf';
  value?: never;
  onChange?: never;
  multiple: {
    limit: number;
    excludedUrls: ReadonlySet<string>;
    onApply: (items: SelectedMedia[]) => void;
  };
});

const originalImages = [
  'atelier.png',
  'atelier-room.png',
  'weg.png',
  'kreis.png',
  'circle-room.png',
  'bluten.png',
  'wald.png',
  'kraft.png',
  'flower.png',
  'gift.png',
  'method.png',
  'room.png',
  'symbol.png'
];

const originalMedia: MediaItem[] =
  originalImages.map(name => ({
    id: `original-${name}`,
    name,
    url: `/images/${name}`,
    source: 'original'
  }));

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  light: '#E5E9D8',
  brown: '#98603C'
};

const button: CSSProperties = {
  display: 'inline-block',
  background: colors.olive,
  color: '#FFFFFF',
  border: 'none',
  borderRadius: '25px',
  padding: '12px 20px',
  fontFamily: 'inherit',
  fontSize: '14px',
  cursor: 'pointer',
  textDecoration: 'none',
  textAlign: 'center'
};

const secondaryButton: CSSProperties = {
  ...button,
  background: 'transparent',
  color: colors.olive,
  border: '1px solid #536B32'
};

const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid #B6C0A1',
  borderRadius: '12px',
  padding: '12px 15px',
  background: '#FFFFFF',
  color: colors.green,
  fontFamily: 'inherit',
  fontSize: '14px'
};

function validImageUrl(value: string) {

  if (!value) return false;

  if (
    value !== value.trim() ||
    /[\u0000-\u001f\u007f\\]/.test(value)
  ) {
    return false;
  }

  if (
    value.startsWith('/') &&
    !value.startsWith('//')
  ) {
    return true;
  }

  try {

    const url = new URL(value);

    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password
    );

  } catch {

    return false;

  }

}

export default function MediaPicker({
  value = '',
  onChange,
  multiple,
  disabled = false,
  kind = 'image'
}: MediaPickerProps) {
  const image = kind === 'image';
  const type = kind === 'pdf' ? 'PDF' : 'Video';
  const plural = kind === 'pdf' ? 'PDFs' : 'Videos';
  const mime = kind === 'pdf' ? 'application/pdf' : kind === 'video' ? 'video/mp4' : 'image/%';
  const validUrl = (url: string) => kind === 'image' ? validImageUrl(url) : courseMediaUrl(url, kind);

  const [supabase] = useState(
    () => createClient()
  );

  const [open, setOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [library, setLibrary] =
    useState<MediaItem[]>([]);

  const [selected, setSelected] =
    useState<string[]>([]);

  const [search, setSearch] =
    useState('');

  const [filter, setFilter] =
    useState<'all' | 'original' | 'library'>(
      'all'
    );

  const [message, setMessage] =
    useState('');

  const [visibleCount, setVisibleCount] =
    useState(24);
  const latestLoad = useRef(0);


  // ========================================
  // MEDIENBIBLIOTHEK LADEN
  // ========================================

  async function loadMedia() {

    const request = ++latestLoad.current;
    setLoading(true);
    setMessage('');

    try {

      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error(
          'Bitte melde dich erneut an.'
        );
      }

      const {
        data: role,
        error: roleError
      } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .single();

      if (
        roleError ||
        !role ||
        !['admin', 'superadmin']
          .includes(role.role)
      ) {
        throw new Error(
          'Keine Zugriffsberechtigung.'
        );
      }

      const items: MediaItem[] = [];

      const pageSize = 200;
      let offset = 0;

      while (true) {

        const {
          data,
          error
        } = await supabase
          .from('cms_media')
          .select(
            'id,file_name,file_path,file_url,file_type,folder,title'
          )
          .eq('folder', 'cms-media')
          .like('file_type', mime)
          .not('file_url', 'is', null)
          .order('created_at', {
            ascending: false
          })
          .order('id')
          .range(
            offset,
            offset + pageSize - 1
          );

        if (error) throw error;

        const rows = data || [];

        rows.forEach(item => {

          if (
            item.file_url &&
            validUrl(item.file_url)
          ) {

            items.push({
              id: item.id,
              name: item.file_name,
              title: item.title,
              url: item.file_url,
              source: isWebsiteOriginal(item) ? 'original' : 'library'
            });

          }

        });

        if (rows.length < pageSize) {
          break;
        }

        offset += pageSize;

      }

      if (request !== latestLoad.current) return;
      setLibrary(items);
      if (multiple) {
        const available = new Set(items.map(item => item.url));
        setSelected(current => current.filter(url => available.has(url)));
      }

    } catch (error) {

      if (request !== latestLoad.current) return;
      console.error(error);

      setLibrary([]);

      setMessage(
        error instanceof Error
          ? error.message
          : 'Die Medienbibliothek konnte nicht geladen werden.'
      );

    } finally {

      if (request === latestLoad.current) setLoading(false);

    }

  }


  // ========================================
  // BILDAUSWAHL ÖFFNEN
  // ========================================

  function openPicker() {

    if (disabled) return;

    setSelected(value ? [value] : []);
    setSearch('');
    setFilter('all');
    setVisibleCount(24);
    setOpen(true);

    void loadMedia();

  }


  // ========================================
  // MIT ESCAPE SCHLIESSEN
  // ========================================

  useEffect(() => {

    if (!open) return;

    function handleKeyDown(
      event: KeyboardEvent
    ) {

      if (event.key === 'Escape') {
        setOpen(false);
      }

    }

    window.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () => {

      window.removeEventListener(
        'keydown',
        handleKeyDown
      );

    };

  }, [open]);


  // ========================================
  // FILTER UND SUCHE
  // ========================================

  const registeredUrls = new Set(library.map(item => item.url));
  const allMedia = !image ? library : [...originalMedia.filter(item => !registeredUrls.has(item.url)), ...library];

  const matchesSearch = createTextSearch(search);
  const filteredMedia = allMedia.filter(item =>
    (filter === 'all' || item.source === filter) && matchesSearch(`${item.title ?? ''} ${item.name}`)
  );

  const visibleMedia =
    filteredMedia.slice(0, visibleCount);

  const selectedItems = selected.flatMap(url => {
    const item = allMedia.find(item => item.url === url);
    return item && !multiple?.excludedUrls.has(url) ? [item] : [];
  });
  const selectedItem = !multiple ? selectedItems[0] : undefined;
  const canApply = !disabled && !loading && selectedItems.length > 0 &&
    (!multiple || selectedItems.length <= multiple.limit);

  function selectItem(item: MediaItem) {
    if (!multiple) {
      setSelected([item.url]);
      return;
    }
    if (loading || multiple.excludedUrls.has(item.url)) return;
    setSelected(current => current.includes(item.url)
      ? current.filter(url => url !== item.url)
      : current.length < multiple.limit ? [...current, item.url] : current);
  }

  function applySelection() {
    if (!canApply || selectedItems.some(item => !validUrl(item.url))) return;
    if (multiple) {
      multiple.onApply(selectedItems.map(({ url, name, title }) => ({ url, name, title })));
    } else if (selectedItem) {
      onChange?.(selectedItem.url, { name: selectedItem.name, title: selectedItem.title });
    }
    setOpen(false);
  }


  // ========================================
  // DARSTELLUNG
  // ========================================

  return (

    <div style={{ marginTop: '15px' }}>

      {/* AKTIONEN */}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >

        <button
          type="button"
          disabled={disabled}
          onClick={openPicker}
          style={{
            ...button,
            opacity: disabled ? 0.5 : 1
          }}
        >
          {multiple ? 'PDFs zur Lektion hinzufügen' : !image ? `${type} auswählen` : '🖼️ Bild auswählen'}
        </button>

        {value && (

          <button
            type="button"
            disabled={disabled}
            onClick={() => {

              if (
                window.confirm(
                  !image ? `Möchtest du den ${type}-Verweis entfernen?` : 'Möchtest du das Bild entfernen?'
                )
              ) {
                onChange?.('');
              }

            }}
            style={{
              ...secondaryButton,
              color: colors.brown,
              borderColor: colors.brown
            }}
          >
            {!image ? `${type}-Verweis entfernen` : 'Bild entfernen'}
          </button>

        )}

      </div>

      <p
        style={{
          fontSize: '13px',
          margin: '12px 0'
        }}
      >
        {multiple ? 'Wähle öffentliche PDFs aus der Medienbibliothek.' : !image ? `Wähle ein öffentliches ${type} aus der Medienbibliothek.`
          : 'Wähle ein Originalbild oder ein Bild aus deiner öffentlichen Medienbibliothek.'}
      </p>


      {/* BILDAUSWAHL */}

      {open && (

        <div
          style={{
            background: colors.cream,
            border: '1px solid #B6C0A1',
            borderRadius: '22px',
            padding: '20px',
            marginTop: '20px'
          }}
        >

          {/* KOPFBEREICH */}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '15px'
            }}
          >

            <h2
              style={{
                fontSize: '23px',
                margin: 0
              }}
            >
              {multiple ? 'PDFs auswählen' : !image ? `${type} auswählen` : 'Bild auswählen'}
            </h2>

            <button
              type="button"
              aria-label={!image ? `${type}-Auswahl schliessen` : 'Bildauswahl schliessen'}
              onClick={() => setOpen(false)}
              style={{
                background: 'transparent',
                color: colors.green,
                border: 'none',
                fontSize: '25px',
                cursor: 'pointer'
              }}
            >
              ×
            </button>

          </div>


          {/* MEDIEN HOCHLADEN */}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              margin: '20px 0'
            }}
          >

            <Link
              href="/admin/medien"
              target="_blank"
              rel="noopener noreferrer"
              style={secondaryButton}
            >
              {!image ? `Neue ${plural} hochladen` : '+ Neue Bilder hochladen'}
            </Link>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadMedia()}
              style={secondaryButton}
            >
              ↻ Aktualisieren
            </button>

          </div>


          {/* SUCHFELD */}

          <input
            type="search"
            aria-label={!image ? `${plural} suchen` : 'Bilder suchen'}
            placeholder={!image ? `${type} suchen …` : 'Bild suchen ...'}
            value={search}
            onChange={event => {
              setSearch(event.target.value);
              setVisibleCount(24);
            }}
            style={field}
          />


          {/* FILTER */}

          <div
            hidden={!image}
            style={{
              display: !image ? 'none' : 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              margin: '18px 0'
            }}
          >

            {([
              {
                id: 'all',
                label: 'Alle Bilder'
              },
              {
                id: 'original',
                label: 'Originalbilder'
              },
              {
                id: 'library',
                label: 'Medienbibliothek'
              }
            ] as const).map(item => (

              <button
                type="button"
                key={item.id}
                aria-pressed={filter === item.id}
                onClick={() => {
                  setFilter(item.id);
                  setVisibleCount(24);
                }}
                style={
                  filter === item.id
                    ? button
                    : secondaryButton
                }
              >
                {item.label}
              </button>

            ))}

          </div>


          {/* STATUSMELDUNGEN */}

          {loading && (
            <p>Medienbibliothek wird geladen ...</p>
          )}

          {message && (

            <p
              role="alert"
              style={{
                color: '#A13B30',
                fontSize: '14px'
              }}
            >
              {message}
            </p>

          )}

          <p style={{ fontSize: '13px' }}>
            {filteredMedia.length} {!image ? plural : 'Bilder'} gefunden
          </p>
          {multiple && <p role="status">{selectedItems.length} von {multiple.limit} verfügbaren Plätzen ausgewählt.</p>}


          {/* BILDERGALERIE */}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fill, minmax(min(100%, 125px), 1fr))',
              gap: '12px',
              maxHeight: '520px',
              overflowY: 'auto',
              padding: '5px'
            }}
          >

            {visibleMedia.map(item => {

              const isSelected = selected.includes(item.url);
              const alreadyLinked = multiple?.excludedUrls.has(item.url) === true;
              const unavailable = alreadyLinked || (multiple !== undefined &&
                (loading || (selectedItems.length >= multiple.limit && !isSelected)));

              return (

                <button
                  type="button"
                  key={item.id}
                  aria-pressed={isSelected}
                  disabled={unavailable}
                  onClick={() => selectItem(item)}
                  style={{
                    position: 'relative',
                    background:
                      isSelected
                        ? colors.light
                        : 'rgba(255,255,255,0.75)',
                    border:
                      isSelected
                        ? '2px solid #536B32'
                        : '2px solid #D7DCCB',
                    borderRadius: '15px',
                    padding: '10px',
                    minWidth: 0,
                    color: colors.green,
                    fontFamily: 'inherit',
                    cursor: unavailable ? 'default' : 'pointer',
                    textAlign: 'center'
                  }}
                >

                  {image && <img
                    src={item.url}
                    alt={item.title || item.name}
                    loading="lazy"
                    style={{
                      width: '100%',
                      height: '110px',
                      objectFit: 'contain',
                      borderRadius: '8px'
                    }}
                  />}

                  <div
                    style={{
                      fontSize: '11px',
                      marginTop: '8px',
                      overflowWrap: 'anywhere'
                    }}
                  >
                    {item.title || item.name}
                  </div>

                  <div
                    style={{
                      fontSize: '10px',
                      marginTop: '5px',
                      color: colors.olive
                    }}
                  >
                    {alreadyLinked ? 'Bereits in dieser Lektion' : item.source === 'original' ? 'Originalbild' : 'Medienbibliothek'}
                  </div>

                  {isSelected && (

                    <span
                      style={{
                        position: 'absolute',
                        top: '7px',
                        right: '7px',
                        background: colors.olive,
                        color: '#FFFFFF',
                        borderRadius: '50%',
                        width: '25px',
                        height: '25px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      ✓
                    </span>

                  )}

                </button>

              );

            })}

          </div>


          {/* KEINE BILDER */}

          {!loading &&
            filteredMedia.length === 0 && (

            <div
              style={{
                textAlign: 'center',
                padding: '30px 15px'
              }}
            >

              <h3>{!image ? `Keine ${plural} gefunden` : 'Keine Bilder gefunden'}</h3>

              <p>
                {!image ? `Ändere deine Suche oder lade ein ${type} hoch.` : 'Ändere deine Suche oder lade neue Bilder hoch.'}
              </p>

            </div>

          )}


          {/* WEITERE BILDER */}

          {visibleCount < filteredMedia.length && (

            <button
              type="button"
              onClick={() =>
                setVisibleCount(
                  previous => previous + 24
                )
              }
              style={{
                ...secondaryButton,
                display: 'block',
                margin: '20px auto'
              }}
            >
              {!image ? `Weitere ${plural} anzeigen` : 'Weitere Bilder anzeigen'}
            </button>

          )}


          {/* AUSGEWÄHLTES BILD */}

          {selectedItem && (

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '15px',
                background: colors.light,
                borderRadius: '15px',
                padding: '15px',
                marginTop: '20px'
              }}
            >

              {image && <img
                src={selectedItem.url}
                alt={selectedItem.name}
                style={{
                  width: '70px',
                  height: '70px',
                  objectFit: 'contain'
                }}
              />}

              <div style={{ minWidth: 0 }}>

                <strong>
                  {!image ? `Ausgewähltes ${type}` : 'Ausgewähltes Bild'}
                </strong>

                <p
                  style={{
                    fontSize: '13px',
                    margin: '5px 0',
                    overflowWrap: 'anywhere'
                  }}
                >
                  {selectedItem.name}
                </p>

                {!image && <a href={selectedItem.url} target="_blank" rel="noopener noreferrer">
                  {type} in neuem Tab ansehen
                </a>}

              </div>

            </div>

          )}


          {multiple && selectedItems.length > 0 && <ol aria-label="Ausgewählte PDFs" style={{ paddingInlineStart: '24px' }}>
            {selectedItems.map(item => <li key={item.url} style={{ marginBlock: '10px', overflowWrap: 'anywhere' }}>
              <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title || item.name}</a>{' '}
              <button type="button" style={secondaryButton} aria-label={`${item.title || item.name} aus Auswahl entfernen`}
                onClick={() => setSelected(current => current.filter(url => url !== item.url))}>Entfernen</button>
            </li>)}
          </ol>}

          {/* BILD ÜBERNEHMEN */}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '12px',
              marginTop: '20px'
            }}
          >

            <button
              type="button"
              disabled={!canApply}
              onClick={applySelection}
              style={{ ...button, opacity: canApply ? 1 : 0.5 }}
            >
              {multiple ? 'Ausgewählte PDFs übernehmen' : !image ? `${type} übernehmen` : '✓ Bild übernehmen'}
            </button>

            <button
              type="button"
              onClick={() => setOpen(false)}
              style={secondaryButton}
            >
              Abbrechen
            </button>

          </div>

        </div>

      )}

    </div>

  );

}
