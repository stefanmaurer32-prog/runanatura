
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '../../../lib/supabase/client';

type Settings = Record<string, string | number | boolean>;

type Media = {
  id: string;
  file_name: string;
  file_url: string;
};

type Revision = {
  version_number: number;
  created_at: string;
};

const panel: React.CSSProperties = {
  background: '#FFFFFF',
  border: '1px solid #B6C0A1',
  borderRadius: '18px',
  padding: '24px',
  marginBottom: '20px',
};

const button: React.CSSProperties = {
  background: '#536B32',
  color: '#FFFFFF',
  border: 'none',
  borderRadius: '25px',
  padding: '12px 22px',
  cursor: 'pointer',
  fontSize: '14px',
};

const field: React.CSSProperties = {
  width: '100%',
  padding: '12px',
  border: '1px solid #B6C0A1',
  borderRadius: '10px',
  background: '#FFFFFF',
  color: '#293C20',
  marginTop: '8px',
};

function safeImage(value: unknown): string {
  if (typeof value !== 'string') return '';

  if (
    !value ||
    /[\u0000-\u001f\u007f\\]/.test(value)
  ) {
    return '';
  }

  if (
    value.startsWith('/') &&
    !value.startsWith('//')
  ) {
    return value;
  }

  try {
    const url = new URL(value);

    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {}

  return '';
}

function safeColor(
  value: unknown,
  fallback = '#293C20'
) {
  return typeof value === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(value)
    ? value
    : fallback;
}

export default function DesignPage() {
  const [supabase] = useState(() => createClient());

  const [settings, setSettings] =
    useState<Settings>({});

  const [original, setOriginal] =
    useState<Settings>({});

  const [media, setMedia] =
    useState<Media[]>([]);

  const [revisions, setRevisions] =
    useState<Revision[]>([]);

  const [version, setVersion] = useState(1);

  const [loading, setLoading] = useState(true);

  const [authorized, setAuthorized] =
    useState(false);

  const [busy, setBusy] = useState(false);

  const [dirty, setDirty] = useState(false);

  const [message, setMessage] = useState('');

  const [preview, setPreview] =
    useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    loadDesign();
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handler);

    return () => {
      window.removeEventListener(
        'beforeunload',
        handler
      );
    };
  }, [dirty]);

  async function loadDesign() {
    setLoading(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setMessage('Bitte melde dich zuerst an.');
        return;
      }

      const { data: role, error: roleError } =
        await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();

      if (
        roleError ||
        !role ||
        !['admin', 'superadmin'].includes(role.role)
      ) {
        setMessage('Keine Administratorberechtigung.');
        return;
      }

      const { data, error } = await supabase
        .from('cms_design')
        .select('*');

      if (error) throw error;

      const draft = data?.find(
        (item) => item.id === 'draft'
      );

      const originalDesign = data?.find(
        (item) => item.id === 'original'
      );

      const published = data?.find(
        (item) => item.id === 'published'
      );

      if (!draft || !originalDesign || !published) {
        throw new Error(
          'Designeinstellungen sind unvollständig.'
        );
      }

      setOriginal(originalDesign.settings);

      setSettings({
        ...originalDesign.settings,
        ...draft.settings,
      });

      setVersion(published.version_number);

      const { data: images, error: mediaError } =
        await supabase
          .from('cms_media')
          .select('id,file_name,file_url')
          .eq('folder', 'cms-media')
          .like('file_type', 'image/%')
          .not('file_url', 'is', null)
          .order('file_name');

      if (mediaError) throw mediaError;

      setMedia(images || []);

      await loadRevisions();

      setDirty(false);
      setAuthorized(true);

    } catch (error: any) {
      setMessage(
        'Fehler: ' + (error.message || String(error))
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadRevisions() {
    const { data, error } = await supabase
      .from('cms_design_revisions')
      .select('version_number,created_at')
      .order('version_number', {
        ascending: false,
      });

    if (error) throw error;

    setRevisions(data || []);
  }

  function update(
    key: string,
    value: string | number | boolean
  ) {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setDirty(true);
    setMessage('');
  }

  function validateSettings() {
    for (const [key, value] of Object.entries(settings)) {
      if (
        key.startsWith('color_') ||
        key.endsWith('_color') ||
        key.startsWith('button_color_')
      ) {
        if (
          typeof value !== 'string' ||
          !/^#[0-9a-fA-F]{6}$/.test(value)
        ) {
          throw new Error(
            'Ungültiger Farbwert: ' + key
          );
        }
      }

      if (
        key.endsWith('_url') &&
        !safeImage(value)
      ) {
        throw new Error(
          'Ungültiger Bildpfad: ' + key
        );
      }

      if (
        typeof value === 'number' &&
        !Number.isFinite(value)
      ) {
        throw new Error(
          'Ungültiger Zahlenwert: ' + key
        );
      }
    }

    if (!String(settings.site_name || '').trim()) {
      throw new Error(
        'Der Website-Name darf nicht leer sein.'
      );
    }
  }

  async function saveDraft() {
    validateSettings();

    const { data, error } = await supabase
      .from('cms_design')
      .update({
        settings,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'draft')
      .select('id')
      .single();

    if (error || !data) {
      throw error || new Error(
        'Entwurf konnte nicht gespeichert werden.'
      );
    }

    setDirty(false);
  }

  async function handleSave() {
    setBusy(true);
    setMessage('');

    try {
      await saveDraft();

      setMessage(
        '✓ Designentwurf erfolgreich gespeichert.'
      );
    } catch (error: any) {
      setMessage('Fehler: ' + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function publishDesign() {
    if (
      !window.confirm(
        'Möchtest du dieses Design veröffentlichen?'
      )
    ) {
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      await saveDraft();

      const { data, error } = await supabase.rpc(
        'cms_publish_design'
      );

      if (error) throw error;

      setVersion(Number(data));

      await loadRevisions();

      setMessage(
        '✓ Designversion ' +
          data +
          ' erfolgreich veröffentlicht.'
      );
    } catch (error: any) {
      setMessage('Fehler: ' + error.message);
    } finally {
      setBusy(false);
    }
  }

  function resetOriginal() {
    if (
      !window.confirm(
        'Originaldesign laden? Nicht gespeicherte Änderungen gehen verloren.'
      )
    ) {
      return;
    }

    setSettings({ ...original });
    setDirty(true);

    setMessage(
      'Originaldesign geladen. Noch nicht veröffentlicht.'
    );
  }

  async function restoreVersion(number: number) {
    if (
      !window.confirm(
        'Version ' +
          number +
          ' als Entwurf wiederherstellen? Der aktuelle Entwurf wird überschrieben.'
      )
    ) {
      return;
    }

    setBusy(true);

    try {
      const { data, error } = await supabase.rpc(
        'cms_restore_design',
        {
          p_version_number: number,
        }
      );

      if (error || !data) {
        throw error || new Error(
          'Wiederherstellung fehlgeschlagen.'
        );
      }

      await loadDesign();

      setMessage(
        '✓ Version ' +
          number +
          ' als Entwurf wiederhergestellt.'
      );
    } catch (error: any) {
      setMessage('Fehler: ' + error.message);
    } finally {
      setBusy(false);
    }
  }

  function textField(
    key: string,
    label: string
  ) {
    return (
      <label
        style={{
          display: 'block',
          marginBottom: '18px',
        }}
      >
        {label}

        <input
          style={field}
          type="text"
          value={String(settings[key] ?? '')}
          maxLength={150}
          onChange={(event) =>
            update(key, event.target.value)
          }
        />
      </label>
    );
  }

  function colorField(
    key: string,
    label: string
  ) {
    const color = safeColor(settings[key]);

    return (
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '15px',
        }}
      >
        <span>{label}</span>

        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <input
            type="color"
            value={color}
            onChange={(event) =>
              update(key, event.target.value)
            }
            style={{
              width: '50px',
              height: '40px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
            }}
          />

          <span>{color.toUpperCase()}</span>
        </span>
      </label>
    );
  }

  function rangeField(
    key: string,
    label: string,
    min: number,
    max: number,
    step = 1,
    unit = ''
  ) {
    const raw = Number(settings[key] ?? min);

    const value = Number.isFinite(raw)
      ? Math.min(max, Math.max(min, raw))
      : min;

    return (
      <label
        style={{
          display: 'block',
          marginBottom: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span>{label}</span>

          <strong>
            {Number(value.toFixed(2))}
            {unit}
          </strong>
        </div>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) =>
            update(
              key,
              Number(event.target.value)
            )
          }
          style={{
            width: '100%',
            accentColor: '#536B32',
            marginTop: '12px',
          }}
        />
      </label>
    );
  }

  function toggleField(
    key: string,
    label: string
  ) {
    return (
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          marginBottom: '15px',
        }}
      >
        <input
          type="checkbox"
          checked={settings[key] === true}
          onChange={(event) =>
            update(key, event.target.checked)
          }
          style={{
            width: '18px',
            height: '18px',
            accentColor: '#536B32',
          }}
        />

        {label}
      </label>
    );
  }

  function imageField(
    key: string,
    label: string
  ) {
    const current = String(settings[key] || '');
    const originalUrl = String(original[key] || '');

    const options = Array.from(
      new Set(
        [
          current,
          originalUrl,
          ...media.map((item) => item.file_url),
        ].filter(Boolean)
      )
    );

    return (
      <div style={{ marginBottom: '24px' }}>
        <label>
          {label}

          <select
            style={field}
            value={current}
            onChange={(event) =>
              update(key, event.target.value)
            }
          >
            {options.map((url) => (
              <option key={url} value={url}>
                {url === originalUrl
                  ? 'Originalbild'
                  : media.find(
                      (item) => item.file_url === url
                    )?.file_name || url}
              </option>
            ))}
          </select>
        </label>

        {safeImage(current) && (
          <img
            src={safeImage(current)}
            alt={label}
            style={{
              width: '150px',
              height: '100px',
              objectFit: 'contain',
              marginTop: '12px',
              borderRadius: '10px',
            }}
          />
        )}

        <div>
          <Link
            href="/admin/medien"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: '12px',
              color: '#536B32',
              textDecoration: 'underline',
            }}
          >
            Neues Bild in Medienbibliothek hochladen →
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={panel}>
        Designverwaltung wird geladen …
      </div>
    );
  }

  if (!authorized) {
    return (
      <div style={panel}>
        <h2>Designverwaltung</h2>
        <p>{message}</p>
        <Link href="/admin">
          ← Zur Administration
        </Link>
      </div>
    );
  }

  const mobile = preview === 'mobile';

  const logoUrl = safeImage(settings.logo_url);

  const backgroundUrl =
    safeImage(settings.background_url);

  const branchUrl =
    safeImage(settings.branch_url);

  const fonts: Record<string, string> = {
    Comfortaa: "'Comfortaa', sans-serif",
    Arial: 'Arial, sans-serif',
    Georgia: 'Georgia, serif',
    Verdana: 'Verdana, sans-serif',
    Tahoma: 'Tahoma, sans-serif',
    'Trebuchet MS': "'Trebuchet MS', sans-serif",
  };

  const previewFont =
    fonts[String(settings.font_family)] ||
    fonts.Comfortaa;

  const corners = [
    {
      key: 'branch_top_left',
      top: 0,
      left: 0,
      transform: 'none',
    },
    {
      key: 'branch_top_right',
      top: 0,
      right: 0,
      transform: 'scaleX(-1)',
    },
    {
      key: 'branch_bottom_left',
      bottom: 0,
      left: 0,
      transform: 'scaleY(-1)',
    },
    {
      key: 'branch_bottom_right',
      bottom: 0,
      right: 0,
      transform: 'scale(-1)',
    },
  ];

  return (
    <div
      style={{
        maxWidth: '1600px',
        margin: '25px auto',
        color: '#293C20',
      }}
    >
      <Link
        href="/admin"
        onClick={(event) => {
          if (
            dirty &&
            !window.confirm(
              'Nicht gespeicherte Änderungen verwerfen?'
            )
          ) {
            event.preventDefault();
          }
        }}
        style={{
          color: '#536B32',
          fontSize: '14px',
        }}
      >
        ← Zur Administration
      </Link>

      <h1
        style={{
          fontSize: '34px',
          marginTop: '20px',
        }}
      >
        🎨 Designverwaltung
      </h1>

      <p>
        Gestalte das Erscheinungsbild von RUNA NATURA.
      </p>

      <div
        style={{
          ...panel,
          background: '#E5E9D8',
        }}
      >
        <strong>
          Veröffentlichte Designversion: {version}
        </strong>

        <p>
          {dirty
            ? '● Nicht gespeicherte Änderungen'
            : '✓ Keine ungespeicherten Änderungen'}
        </p>
      </div>

      {message && (
        <div
          role="status"
          style={{
            ...panel,
            background: message.startsWith('Fehler')
              ? '#FBE9E7'
              : '#E5E9D8',
          }}
        >
          {message}
        </div>
      )}

      <fieldset
        disabled={busy}
        style={{
          border: 'none',
          padding: 0,
          margin: 0,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '25px',
          }}
        >
          <button
            style={button}
            onClick={handleSave}
          >
            💾 Entwurf speichern
          </button>

          <button
            style={button}
            onClick={publishDesign}
          >
            🌐 Design veröffentlichen
          </button>

          <button
            style={{
              ...button,
              background: '#98603C',
            }}
            onClick={resetOriginal}
          >
            ↶ Originaldesign laden
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
            gap: '24px',
            alignItems: 'start',
          }}
        >
          <div>

            <section style={panel}>
              <h2>Markenauftritt</h2>

              {textField(
                'site_name',
                'Website-Name'
              )}

              {textField(
                'site_claim',
                'Claim'
              )}

              {imageField(
                'logo_url',
                'Logo'
              )}

              {rangeField(
                'logo_width_desktop',
                'Logogrösse Desktop',
                10, 70, 0.5, '%'
              )}

              {rangeField(
                'logo_width_mobile',
                'Logogrösse Smartphone',
                10, 90, 1, '%'
              )}

              {rangeField(
                'logo_max_width',
                'Maximale Logobreite',
                100, 700, 10, ' px'
              )}
            </section>

            <section style={panel}>
              <h2>Hintergrund</h2>

              {toggleField(
                'background_enabled',
                'Hintergrundbild anzeigen'
              )}

              {imageField(
                'background_url',
                'Hintergrundbild'
              )}

              {colorField(
                'background_color',
                'Hintergrundfarbe'
              )}
            </section>

            <section style={panel}>
              <h2>🌿 Dekorative Blätter</h2>

              {imageField(
                'branch_url',
                'Dekorationsbild'
              )}

              {toggleField(
                'branch_top_left',
                'Oben links'
              )}

              {toggleField(
                'branch_top_right',
                'Oben rechts'
              )}

              {toggleField(
                'branch_bottom_left',
                'Unten links'
              )}

              {toggleField(
                'branch_bottom_right',
                'Unten rechts'
              )}

              {rangeField(
                'branch_opacity',
                'Deckkraft',
                0, 1, 0.05
              )}

              {rangeField(
                'branch_saturation',
                'Farbsättigung',
                0, 2, 0.05
              )}

              {rangeField(
                'branch_width_desktop',
                'Breite Desktop',
                5, 45, 1, ' vw'
              )}

              {rangeField(
                'branch_width_mobile',
                'Breite Smartphone',
                5, 45, 1, ' vw'
              )}

              {rangeField(
                'branch_max_width_desktop',
                'Maximalbreite Desktop',
                50, 600, 10, ' px'
              )}

              {rangeField(
                'branch_max_width_mobile',
                'Maximalbreite Smartphone',
                50, 300, 10, ' px'
              )}
            </section>

            <section style={panel}>
              <h2>Farbgestaltung</h2>

              {colorField('color_cream', 'Creme')}
              {colorField('color_green', 'Dunkelgrün')}
              {colorField('color_olive', 'Olivgrün')}
              {colorField('color_sage', 'Salbeigrün')}
              {colorField('color_brown', 'Braun')}
              {colorField('color_gold', 'Gold')}
              {colorField('heading_color', 'Überschriften')}
              {colorField('text_color', 'Fliesstext')}
            </section>

            <section style={panel}>
              <h2>Schriftgestaltung</h2>

              <label>
                Schriftart

                <select
                  style={{
                    ...field,
                    marginBottom: '20px',
                  }}
                  value={String(settings.font_family)}
                  onChange={(event) =>
                    update(
                      'font_family',
                      event.target.value
                    )
                  }
                >
                  {Object.keys(fonts).map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </label>

              {rangeField(
                'font_size_desktop',
                'Schriftgrösse Desktop',
                12, 25, 1, ' px'
              )}

              {rangeField(
                'font_size_mobile',
                'Schriftgrösse Smartphone',
                12, 24, 1, ' px'
              )}

              {rangeField(
                'font_weight',
                'Schriftstärke',
                400, 700, 100
              )}

              {rangeField(
                'line_height',
                'Zeilenabstand',
                1.2, 2.5, 0.1
              )}
            </section>

            <section style={panel}>
              <h2>Buttons</h2>

              {colorField(
                'button_color_start',
                'Farbverlauf – Anfang'
              )}

              {colorField(
                'button_color_end',
                'Farbverlauf – Ende'
              )}

              {colorField(
                'button_text_color',
                'Button-Schriftfarbe'
              )}

              {rangeField(
                'button_radius',
                'Button-Rundung',
                0, 60, 1, ' px'
              )}

              {rangeField(
                'button_font_size',
                'Button-Schriftgrösse',
                10, 22, 1, ' px'
              )}
            </section>

            <section style={panel}>
              <h2>Newsletter</h2>

              {rangeField(
                'newsletter_radius_desktop',
                'Rundung Desktop',
                0, 120, 5, ' px'
              )}

              {rangeField(
                'newsletter_radius_mobile',
                'Rundung Smartphone',
                0, 60, 1, ' px'
              )}
            </section>

          </div>

          <div>

            <section style={panel}>
              <h2>👁 Live-Vorschau</h2>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginBottom: '20px',
                }}
              >
                <button
                  style={{
                    ...button,
                    background:
                      preview === 'desktop'
                        ? '#536B32'
                        : '#98603C',
                  }}
                  onClick={() =>
                    setPreview('desktop')
                  }
                >
                  🖥 Desktop
                </button>

                <button
                  style={{
                    ...button,
                    background:
                      preview === 'mobile'
                        ? '#536B32'
                        : '#98603C',
                  }}
                  onClick={() =>
                    setPreview('mobile')
                  }
                >
                  📱 Smartphone
                </button>
              </div>

              <div
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  width: '100%',
                  maxWidth: mobile
                    ? '375px'
                    : '100%',
                  margin: 'auto',
                  minHeight: '420px',
                  border: '1px solid #B6C0A1',
                  borderRadius: '16px',
                  backgroundColor: safeColor(
                    settings.background_color,
                    '#F6F4E7'
                  ),
                  backgroundImage:
                    settings.background_enabled &&
                    backgroundUrl
                      ? `url(${JSON.stringify(backgroundUrl)})`
                      : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  color: safeColor(
                    settings.text_color
                  ),
                  fontFamily: previewFont,
                  fontSize: Number(
                    mobile
                      ? settings.font_size_mobile
                      : settings.font_size_desktop
                  ),
                  fontWeight: Number(
                    settings.font_weight
                  ),
                  lineHeight: Number(
                    settings.line_height
                  ),
                  textAlign: 'center',
                  padding: '20px 12px',
                }}
              >
                {branchUrl &&
                  corners.map((corner) =>
                    settings[corner.key] ? (
                      <img
                        key={corner.key}
                        src={branchUrl}
                        alt=""
                        style={{
                          position: 'absolute',
                          top: corner.top,
                          bottom: corner.bottom,
                          left: corner.left,
                          right: corner.right,
                          transform: corner.transform,
                          width: `${
                            mobile
                              ? settings.branch_width_mobile
                              : settings.branch_width_desktop
                          }%`,
                          maxWidth: Number(
                            mobile
                              ? settings.branch_max_width_mobile
                              : settings.branch_max_width_desktop
                          ),
                          opacity: Number(
                            settings.branch_opacity
                          ),
                          filter: `saturate(${Number(
                            settings.branch_saturation
                          )})`,
                          pointerEvents: 'none',
                        }}
                      />
                    ) : null
                  )}

                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                  }}
                >
                  {logoUrl && (
                    <img
                      src={logoUrl}
                      alt={String(settings.site_name)}
                      style={{
                        width: `${
                          mobile
                            ? settings.logo_width_mobile
                            : settings.logo_width_desktop
                        }%`,
                        maxWidth: Number(
                          settings.logo_max_width
                        ),
                        height: 'auto',
                      }}
                    />
                  )}

                  <p>
                    {String(settings.site_claim)}
                  </p>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'center',
                      flexWrap: 'wrap',
                      gap: '12px',
                      margin: '20px 0',
                      fontSize: '11px',
                    }}
                  >
                    {mobile
                      ? '☰ MENÜ'
                      : 'START · NATURATELIER · WEGBEGLEITUNG · KONTAKT'}
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: mobile
                        ? '1fr'
                        : 'repeat(3, minmax(0, 1fr))',
                      gap: '12px',
                    }}
                  >
                    {[
                      {
                        title: 'Naturatelier',
                        image: '/images/atelier.png',
                      },
                      {
                        title: 'Wegbegleitung',
                        image: '/images/weg.png',
                      },
                      {
                        title: 'Seelenschwestern-Kreis',
                        image: '/images/kreis.png',
                      },
                    ].map((offer) => (
                      <div key={offer.title}>
                        <img
                          src={offer.image}
                          alt={offer.title}
                          style={{
                            width: '100%',
                            maxWidth: mobile
                              ? '240px'
                              : '100%',
                          }}
                        />

                        <div
                          style={{
                            color: safeColor(
                              settings.heading_color
                            ),
                            fontSize: mobile
                              ? '20px'
                              : '13px',
                            margin: '10px 0',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {offer.title}
                        </div>

                        <span
                          style={{
                            display: 'inline-block',
                            padding: '10px 12px',
                            color: safeColor(
                              settings.button_text_color,
                              '#FFFFFF'
                            ),
                            background: `linear-gradient(
                              135deg,
                              ${safeColor(
                                settings.button_color_start,
                                '#647545'
                              )},
                              ${safeColor(
                                settings.button_color_end,
                                '#344B25'
                              )}
                            )`,
                            borderRadius: Number(
                              settings.button_radius
                            ),
                            fontSize: Number(
                              settings.button_font_size
                            ),
                          }}
                        >
                          Mehr erfahren →
                        </span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      border: `1px solid ${safeColor(
                        settings.color_sage,
                        '#B6C0A1'
                      )}`,
                      borderRadius: Number(
                        mobile
                          ? settings.newsletter_radius_mobile
                          : settings.newsletter_radius_desktop
                      ),
                      padding: '20px',
                      marginTop: '30px',
                    }}
                  >
                    <img
                      src="/images/gift.png"
                      alt=""
                      style={{ width: '70px' }}
                    />

                    <div
                      style={{
                        color: safeColor(
                          settings.heading_color
                        ),
                      }}
                    >
                      Mein Geschenk für dich
                    </div>

                    <small>Newsletter</small>
                  </div>

                  <div
                    style={{
                      marginTop: '30px',
                      paddingTop: '15px',
                      borderTop: `1px solid ${safeColor(
                        settings.color_sage,
                        '#B6C0A1'
                      )}`,
                      fontSize: '12px',
                    }}
                  >
                    {String(settings.site_name)}
                    {' · '}
                    {String(settings.site_claim)}

                    <p>
                      Impressum · Kontakt · Datenschutz · AGB
                    </p>
                  </div>
                </div>
              </div>

              <p style={{ fontSize: '12px' }}>
                Vereinfachte Designvorschau mit den
                ursprünglichen RUNA NATURA Bildern.
              </p>
            </section>

            <section style={panel}>
              <h2>🕒 Versionsverlauf</h2>

              {revisions.map((revision) => (
                <div
                  key={revision.version_number}
                  style={{
                    borderBottom: '1px solid #E5E9D8',
                    padding: '16px 0',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div>
                    <strong>
                      Version {revision.version_number}
                    </strong>

                    {revision.version_number === version && (
                      <span
                        style={{
                          color: '#536B32',
                          marginLeft: '8px',
                          fontSize: '12px',
                        }}
                      >
                        ✓ Veröffentlicht
                      </span>
                    )}

                    <div style={{ fontSize: '12px' }}>
                      {new Date(
                        revision.created_at
                      ).toLocaleString('de-CH')}
                    </div>
                  </div>

                  <button
                    style={{
                      ...button,
                      fontSize: '12px',
                    }}
                    onClick={() =>
                      restoreVersion(
                        revision.version_number
                      )
                    }
                  >
                    Wiederherstellen
                  </button>
                </div>
              ))}
            </section>

          </div>
        </div>
      </fieldset>
    </div>
  );
}
