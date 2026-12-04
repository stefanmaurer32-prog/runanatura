
'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../../../../lib/supabase/client';
import MediaPicker from '../../../../components/MediaPicker';
import OfferSessions from '../../../../components/OfferSessions';

type Category = {
  id: string;
  name: string;
  active: boolean;
};

type OfferStatus =
  'draft' | 'published' | 'archived';

type OfferForm = {
  category_id: string;
  title: string;
  slug: string;
  subtitle: string;
  short_description: string;
  description: string;
  image_url: string;
  location: string;
  location_type: string;
  price: number;
  duration_minutes: number;
  min_participants: number;
  max_participants: number;
  run_warning_days: number | null;
  run_decision_days: number | null;
  booking_enabled: boolean;
  waitlist_enabled: boolean;
  booking_notice_hours: number;
  cancellation_notice_hours: number;
  cancellation_policy: 'none' | 'deadline' | 'request';
  booking_type: string;
  requirements: string;
  included_services: string;
  what_to_bring: string;
  seo_title: string;
  seo_description: string;
  featured: boolean;
  sort_order: number;
  status: OfferStatus;
};

const initialForm: OfferForm = {
  category_id: '',
  title: '',
  slug: '',
  subtitle: '',
  short_description: '',
  description: '',
  image_url: '',
  location: '',
  location_type: 'onsite',
  price: 0,
  duration_minutes: 60,
  min_participants: 1,
  max_participants: 1,
  run_warning_days: null,
  run_decision_days: null,
  booking_enabled: false,
  waitlist_enabled: false,
  booking_notice_hours: 24,
  cancellation_notice_hours: 48,
  cancellation_policy: 'deadline',
  booking_type: 'fixed_date',
  requirements: '',
  included_services: '',
  what_to_bring: '',
  seo_title: '',
  seo_description: '',
  featured: false,
  sort_order: 0,
  status: 'draft'
};

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  light: '#E5E9D8',
  brown: '#98603C'
};

const panel: CSSProperties = {
  background: 'rgba(255,255,255,0.75)',
  border: '1px solid #B6C0A1',
  borderRadius: '22px',
  padding: '22px',
  marginBottom: '22px',
  minWidth: 0
};

const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '12px 15px',
  border: '1px solid #B6C0A1',
  borderRadius: '12px',
  background: '#FFFFFF',
  color: '#293C20',
  fontFamily: 'inherit',
  fontSize: '14px'
};

const button: CSSProperties = {
  display: 'inline-block',
  background: '#536B32',
  color: '#FFFFFF',
  padding: '12px 22px',
  border: 'none',
  borderRadius: '25px',
  fontFamily: 'inherit',
  fontSize: '14px',
  cursor: 'pointer',
  textDecoration: 'none',
  textAlign: 'center'
};

const grid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
  gap: '18px'
};

function createSlug(value: string) {

  return value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

}

function validImage(value: string) {

  if (!value) return true;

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

export default function OfferEditor() {

  const params = useParams<{ id: string }>();
  const router = useRouter();

  const id = params.id;
  const isNew = id === 'neu';

  const [supabase] = useState(
    () => createClient()
  );

  const [form, setForm] =
    useState<OfferForm>({ ...initialForm });

  const [categories, setCategories] =
    useState<Category[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [authorized, setAuthorized] =
    useState(false);

  const [ready, setReady] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const [dirty, setDirty] =
    useState(false);

  const [message, setMessage] =
    useState('');

  const [messageError, setMessageError] =
    useState(false);

  const [preview, setPreview] =
    useState(false);

  const [publishedAt, setPublishedAt] =
    useState<string | null>(null);


  // ========================================
  // DATEN LADEN
  // ========================================

  useEffect(() => {

    let active = true;
    const readCategories = () => supabase.from('offer_categories').select('id,name,active')
      .order('sort_order').order('name');

    async function refreshCategories() {
      const { data, error } = await readCategories();
      if (active && !error) setCategories(data ?? []);
    }

    async function loadData() {

      setLoading(true);
      setReady(false);
      setAuthorized(false);
      setMessage('');
      setDirty(false);

      try {

        const {
          data: { user },
          error: authError
        } = await supabase.auth.getUser();

        if (authError || !user) {

          throw new Error(
            'Bitte melde dich zuerst an.'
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
            'Zugriff verweigert.'
          );

        }

        if (!active) return;

        setAuthorized(true);

        const {
          data: categoryData,
          error: categoryError
        } = await readCategories();

        if (categoryError) {
          throw categoryError;
        }

        if (!active) return;

        const availableCategories =
          categoryData || [];

        setCategories(availableCategories);

        if (isNew) {

          setForm({
            ...initialForm,
            category_id:
              availableCategories.find(
                item => item.active
              )?.id || ''
          });

          setPublishedAt(null);

        } else {

          const {
            data: offer,
            error: offerError
          } = await supabase
            .from('offers')
            .select('*')
            .eq('id', id)
            .single();

          if (offerError || !offer) {

            throw new Error(
              'Das Angebot wurde nicht gefunden.'
            );

          }

          if (!active) return;

          setForm({

            category_id: offer.category_id,

            title: offer.title || '',

            slug: offer.slug || '',

            subtitle: offer.subtitle || '',

            short_description:
              offer.short_description || '',

            description:
              offer.description || '',

            image_url:
              offer.image_url || '',

            location:
              offer.location || '',

            location_type:
              offer.location_type,

            price:
              Number(offer.price),

            duration_minutes:
              offer.duration_minutes,

            min_participants:
              offer.min_participants,

            max_participants:
              offer.max_participants,

            run_warning_days: offer.run_warning_days ?? null,
            run_decision_days: offer.run_decision_days ?? null,

            booking_enabled:
              offer.booking_enabled,

            waitlist_enabled:
              offer.waitlist_enabled,

            booking_notice_hours:
              offer.booking_notice_hours,

            cancellation_notice_hours:
              offer.cancellation_notice_hours,
            cancellation_policy: offer.cancellation_policy === 'none' || offer.cancellation_policy === 'request' ? offer.cancellation_policy : 'deadline',

            booking_type:
              offer.booking_type,

            requirements:
              offer.requirements || '',

            included_services:
              offer.included_services || '',

            what_to_bring:
              offer.what_to_bring || '',

            seo_title:
              offer.seo_title || '',

            seo_description:
              offer.seo_description || '',

            featured:
              offer.featured,

            sort_order:
              offer.sort_order,

            status:
              offer.status

          });

          setPublishedAt(
            offer.published_at || null
          );

        }

        setReady(true);

      } catch (error) {

        console.error(error);

        if (active) {

          setMessage(
            error instanceof Error
              ? error.message
              : 'Das Angebot konnte nicht geladen werden.'
          );

          setMessageError(true);

        }

      } finally {

        if (active) {
          setLoading(false);
        }

      }

    }

    void loadData();
    window.addEventListener('focus', refreshCategories);

    return () => {
      active = false;
      window.removeEventListener('focus', refreshCategories);
    };

  }, [id, isNew, supabase]);


  // ========================================
  // UNGESPEICHERTE ÄNDERUNGEN
  // ========================================

  useEffect(() => {

    function handleBeforeUnload(
      event: BeforeUnloadEvent
    ) {

      if (!dirty) return;

      event.preventDefault();
      event.returnValue = '';

    }

    window.addEventListener(
      'beforeunload',
      handleBeforeUnload
    );

    return () => {

      window.removeEventListener(
        'beforeunload',
        handleBeforeUnload
      );

    };

  }, [dirty]);


  // ========================================
  // FORMULAR AKTUALISIEREN
  // ========================================

  function update<K extends keyof OfferForm>(
    key: K,
    value: OfferForm[K]
  ) {

    setForm(previous => {

      const next = {
        ...previous,
        [key]: value
      };

      if (key === 'title' && isNew) {

        next.slug =
          createSlug(String(value));

      }

      return next;

    });

    setDirty(true);
    setMessage('');

  }


  // ========================================
  // VALIDIERUNG
  // ========================================

  function validate(status: OfferStatus) {

    if (!form.title.trim()) {

      return 'Bitte einen Angebotstitel eingeben.';

    }

    if (!form.category_id) {

      return 'Bitte eine Kategorie auswählen.';

    }

    if (
      !categories.some(
        item => item.id === form.category_id
      )
    ) {

      return 'Die ausgewählte Kategorie ist ungültig.';

    }

    if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/
        .test(form.slug)
    ) {

      return 'Bitte eine gültige URL-Bezeichnung eingeben.';

    }

    if (
      !Number.isFinite(form.price) ||
      form.price < 0 ||
      form.price > 99999999.99 ||
      Math.abs(
        form.price * 100 -
        Math.round(form.price * 100)
      ) > 0.000001
    ) {

      return 'Bitte einen gültigen Preis mit maximal zwei Dezimalstellen eingeben.';

    }

    if (
      !Number.isInteger(
        form.duration_minutes
      ) ||
      form.duration_minutes < 1 ||
      form.duration_minutes > 10080
    ) {

      return 'Bitte eine gültige Dauer eingeben.';

    }

    if (
      !Number.isInteger(
        form.min_participants
      ) ||
      !Number.isInteger(
        form.max_participants
      ) ||
      form.min_participants < 1 ||
      form.max_participants <
        form.min_participants ||
      form.max_participants > 10000
    ) {

      return 'Bitte die Teilnehmerzahlen überprüfen.';

    }

    if (form.run_warning_days !== null && (
      form.run_decision_days === null ||
      !Number.isInteger(form.run_warning_days) || !Number.isInteger(form.run_decision_days) ||
      form.run_decision_days < 0 || form.run_warning_days > 32767 ||
      form.run_warning_days < form.run_decision_days
    )) {
      return 'Die Vorwarnung muss am Tag der Entscheidungsfrist oder früher beginnen. Gib beide Fristen in ganzen Tagen an.';
    }

    if (
      !Number.isInteger(
        form.booking_notice_hours
      ) ||
      form.booking_notice_hours < 0 ||
      form.booking_notice_hours > 8760
    ) {

      return 'Die Buchungsfrist ist ungültig.';

    }

    if (
      form.cancellation_policy === 'deadline' && (
        !Number.isInteger(form.cancellation_notice_hours) ||
        form.cancellation_notice_hours < 0 ||
        form.cancellation_notice_hours > 8760
      )
    ) {

      return 'Die Stornierungsfrist ist ungültig.';

    }

    if (
      !Number.isInteger(form.sort_order) ||
      form.sort_order < 0 ||
      form.sort_order > 1000000
    ) {

      return 'Die Sortierreihenfolge ist ungültig.';

    }

    if (!validImage(form.image_url)) {

      return 'Die Bildadresse ist ungültig.';

    }

    if (status === 'published') {

      if (!form.description.trim()) {

        return 'Für die Veröffentlichung ist eine Beschreibung erforderlich.';

      }

      if (
        !categories.some(
          item =>
            item.id === form.category_id &&
            item.active
        )
      ) {

        return 'Bitte eine aktive Kategorie auswählen.';

      }

      if (
        form.location_type !== 'online' &&
        !form.location.trim()
      ) {

        return 'Bitte einen Veranstaltungsort eingeben.';

      }

    }

    return null;

  }


  // ========================================
  // ANGEBOT SPEICHERN
  // ========================================

  async function saveOffer(
    status: OfferStatus
  ) {

    if (
      busy ||
      !authorized ||
      !ready
    ) return;

    const validationError =
      validate(status);

    if (validationError) {

      setMessage(validationError);
      setMessageError(true);

      return;

    }

    if (
      status === 'published' &&
      !window.confirm(
        'Möchtest du dieses Angebot veröffentlichen?'
      )
    ) {

      return;

    }

    if (
      status === 'draft' &&
      form.status === 'published' &&
      !window.confirm(
        'Das veröffentlichte Angebot wird in einen Entwurf zurückgesetzt und später nicht mehr öffentlich angezeigt. Fortfahren?'
      )
    ) {

      return;

    }

    if (form.status === 'archived') {

      setMessage(
        'Bitte stelle das archivierte Angebot zuerst in der Übersicht wieder her.'
      );

      setMessageError(true);

      return;

    }

    setBusy(true);
    setMessage('');

    try {

      const nextPublishedAt =
        status === 'published'
          ? publishedAt ||
            new Date().toISOString()
          : null;

      const payload = {

        ...form,

        title: form.title.trim(),

        slug: form.slug.trim(),

        currency: 'CHF',
        cancellation_notice_hours: Number.isInteger(form.cancellation_notice_hours) && form.cancellation_notice_hours >= 0 && form.cancellation_notice_hours <= 8760 ? form.cancellation_notice_hours : 48,

        status,

        booking_enabled:
          status === 'published'
            ? form.booking_enabled
            : false,

        published_at:
          nextPublishedAt

      };

      const result = isNew

        ? await supabase
            .from('offers')
            .insert(payload)
            .select('id')
            .single()

        : await supabase
            .from('offers')
            .update(payload)
            .eq('id', id)
            .neq('status', 'archived')
            .select('id')
            .single();

      if (result.error) {
        throw result.error;
      }

      if (!result.data?.id) {

        throw new Error(
          'Das Angebot konnte nicht gespeichert werden.'
        );

      }

      setForm(previous => ({

        ...previous,
        cancellation_notice_hours: payload.cancellation_notice_hours,

        status,

        booking_enabled:
          payload.booking_enabled

      }));

      setPublishedAt(nextPublishedAt);
      setDirty(false);
      setMessageError(false);

      setMessage(

        status === 'published'

          ? 'Das Angebot wurde veröffentlicht.'

          : 'Der Entwurf wurde gespeichert.'

      );

      if (isNew) {

        router.replace(
          `/admin/angebote/${result.data.id}`
        );

      } else {

        router.refresh();

      }

    } catch (error: any) {

      console.error(error);

      setMessageError(true);

      if (error?.code === '23505') {

        setMessage(
          'Diese URL-Bezeichnung existiert bereits. Bitte ändere sie.'
        );

      } else {

        setMessage(
          'Das Angebot konnte nicht gespeichert werden.'
        );

      }

    } finally {

      setBusy(false);

    }

  }


  // ========================================
  // TEXTFELDER
  // ========================================

  function textField(
    label: string,
    key: keyof OfferForm,
    placeholder = '',
    maxLength = 250
  ) {

    return (

      <label
        style={{
          display: 'block',
          marginBottom: '16px'
        }}
      >

        <span
          style={{
            display: 'block',
            fontWeight: 600,
            marginBottom: '7px'
          }}
        >
          {label}
        </span>

        <input
          type="text"
          value={String(form[key])}
          placeholder={placeholder}
          maxLength={maxLength}
          onChange={event =>
            update(
              key,
              event.target.value as never
            )
          }
          style={field}
        />

      </label>

    );

  }


  // ========================================
  // TEXTBEREICHE
  // ========================================

  function textArea(
    label: string,
    key: keyof OfferForm,
    rows = 4,
    maxLength = 20000
  ) {

    return (

      <label
        style={{
          display: 'block',
          marginBottom: '16px'
        }}
      >

        <span
          style={{
            display: 'block',
            fontWeight: 600,
            marginBottom: '7px'
          }}
        >
          {label}
        </span>

        <textarea
          value={String(form[key])}
          rows={rows}
          maxLength={maxLength}
          onChange={event =>
            update(
              key,
              event.target.value as never
            )
          }
          style={{
            ...field,
            resize: 'vertical'
          }}
        />

      </label>

    );

  }


  // ========================================
  // ZAHLENFELDER
  // ========================================

  function numberField(
    label: string,
    key: keyof OfferForm,
    min = 0,
    step = 1,
    max?: number
  ) {

    return (

      <label style={{ display: 'block' }}>

        <span
          style={{
            display: 'block',
            fontWeight: 600,
            marginBottom: '7px'
          }}
        >
          {label}
        </span>

        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={
            Number.isFinite(Number(form[key]))
              ? Number(form[key])
              : ''
          }
          onChange={event =>
            update(
              key,
              event.target.valueAsNumber as never
            )
          }
          style={field}
        />

      </label>

    );

  }


  // ========================================
  // CHECKBOXEN
  // ========================================

  function toggle(
    label: string,
    key:
      | 'booking_enabled'
      | 'waitlist_enabled'
      | 'featured'
  ) {

    return (

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '15px',
          padding: '14px 0',
          borderBottom: '1px solid #DDE2D0',
          cursor: 'pointer'
        }}
      >

        <span>{label}</span>

        <input
          type="checkbox"
          checked={form[key]}
          onChange={event =>
            update(key, event.target.checked)
          }
          style={{
            width: '21px',
            height: '21px',
            accentColor: colors.olive,
            flexShrink: 0
          }}
        />

      </label>

    );

  }


  // ========================================
  // LADEANZEIGE
  // ========================================

  if (loading) {

    return (

      <section style={panel}>

        <h2>Angebot wird geladen ...</h2>

      </section>

    );

  }


  // ========================================
  // ZUGRIFFSKONTROLLE
  // ========================================

  if (!authorized || !ready) {

    return (

      <section style={panel}>

        <h1>

          {!authorized

            ? 'Zugriff verweigert'

            : 'Angebot nicht verfügbar'}

        </h1>

        <p>{message}</p>

        <Link
          href={
            authorized
              ? '/admin/angebote'
              : '/admin/login'
          }
          style={button}
        >
          Zurück
        </Link>

      </section>

    );

  }

  const readOnly =
    form.status === 'archived';

  const categoryName =
    categories.find(
      item => item.id === form.category_id
    )?.name || 'Keine Kategorie';


  // ========================================
  // ANGEBOTSEDITOR
  // ========================================

  return (

    <section
      style={{
        maxWidth: '1150px',
        margin: '25px auto',
        color: colors.green
      }}
    >


      {/* KOPFBEREICH */}

      <div style={{ marginBottom: '25px' }}>

        <Link
          href="/admin/angebote"
          onClick={event => {

            if (
              busy ||
              (
                dirty &&
                !window.confirm(
                  'Ungespeicherte Änderungen verwerfen?'
                )
              )
            ) {

              event.preventDefault();

            }

          }}
          style={{
            color: colors.olive,
            fontSize: '14px'
          }}
        >
          ← Zur Angebotsübersicht
        </Link>

        <h1
          style={{
            fontSize: 'clamp(25px, 4vw, 40px)',
            marginTop: '15px'
          }}
        >

          {isNew

            ? 'Neues Angebot erstellen'

            : 'Angebot bearbeiten'}

        </h1>

        <p>

          Erstelle und verwalte deine Coachings,
          Naturworkshops und Veranstaltungen.

        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >

          <span
            style={{
              background: colors.light,
              padding: '7px 15px',
              borderRadius: '20px',
              fontSize: '13px'
            }}
          >

            {
              form.status === 'published'

                ? 'Veröffentlicht'

                : form.status === 'archived'

                  ? 'Archiviert'

                  : 'Entwurf'
            }

          </span>

          {dirty && (

            <span
              style={{
                color: colors.brown,
                fontSize: '13px',
                padding: '7px'
              }}
            >
              Ungespeicherte Änderungen
            </span>

          )}

        </div>

      </div>


      {/* STATUSMELDUNGEN */}

      {message && (

        <div
          role={messageError ? 'alert' : 'status'}
          style={{
            ...panel,
            background:
              messageError
                ? '#FBE8E4'
                : colors.light,
            color:
              messageError
                ? '#A13B30'
                : colors.green
          }}
        >
          {message}
        </div>

      )}

      {readOnly && (

        <div style={panel}>

          Dieses Angebot ist archiviert.
          Bitte stelle es zuerst über die
          Angebotsübersicht wieder her.

        </div>

      )}


      <fieldset
        disabled={busy || readOnly}
        style={{
          border: 'none',
          padding: 0,
          margin: 0,
          minWidth: 0
        }}
      >


        {/* ALLGEMEINE INFORMATIONEN */}

        <div style={panel}>

          <h2>🌿 Allgemeine Informationen</h2>

          {textField(
            'Angebotstitel *',
            'title',
            'z. B. Blütenzauber Workshop'
          )}

          <label
            style={{
              display: 'block',
              marginBottom: '7px'
            }}
          >

            <strong>Kategorie *</strong>

            <select
              value={form.category_id}
              onChange={event =>
                update(
                  'category_id',
                  event.target.value
                )
              }
              style={{
                ...field,
                marginTop: '7px'
              }}
            >

              <option value="">
                Kategorie auswählen
              </option>

              {categories.map(category => (

                <option
                  key={category.id}
                  value={category.id}
                  disabled={
                    !category.active &&
                    category.id !== form.category_id
                  }
                >

                  {category.name}

                  {!category.active
                    ? ' (deaktiviert)'
                    : ''}

                </option>

              ))}

            </select>

          </label>

          <p style={{ margin: '0 0 16px' }}>
            <Link href="/admin/angebote#angebotskategorien" target="_blank" rel="noopener">
              Kategorien verwalten (neuer Tab)
            </Link>
          </p>

          {textField(
            'URL-Bezeichnung *',
            'slug',
            'bluetenzauber-workshop'
          )}

          <small>

            Diese Bezeichnung wird später für
            die öffentliche Angebotsadresse verwendet.

          </small>

          <div style={{ marginTop: '20px' }}>

            {textField(
              'Untertitel',
              'subtitle',
              'Ein besonderer Moment für dich'
            )}

            {textArea(
              'Kurzbeschreibung',
              'short_description',
              3,
              1000
            )}

            {textArea(
              'Ausführliche Beschreibung',
              'description',
              8
            )}

          </div>

        </div>


        {/* ANGEBOTSBILD UND MEDIENBIBLIOTHEK */}

        <div style={panel}>

          <h2>🖼️ Angebotsbild</h2>

          <MediaPicker
            value={form.image_url}
            onChange={url =>
              update('image_url', url)
            }
            disabled={busy || readOnly}
          />

          {form.image_url &&
            validImage(form.image_url) && (

            <div
              style={{
                textAlign: 'center',
                background: colors.cream,
                borderRadius: '20px',
                padding: '20px',
                margin: '20px 0'
              }}
            >

              <img
                src={form.image_url}
                alt={form.title || 'Angebotsbild'}
                style={{
                  display: 'block',
                  width: '100%',
                  maxWidth: '350px',
                  maxHeight: '280px',
                  objectFit: 'contain',
                  margin: '0 auto'
                }}
              />

              <p
                style={{
                  fontSize: '13px',
                  color: colors.olive,
                  marginTop: '15px'
                }}
              >
                Aktuelles Angebotsbild
              </p>

            </div>

          )}

          <details
            style={{
              marginTop: '20px'
            }}
          >

            <summary
              style={{
                cursor: 'pointer',
                fontSize: '13px',
                color: colors.olive
              }}
            >
              Bildadresse manuell eingeben
            </summary>

            <div style={{ marginTop: '15px' }}>

              {textField(
                'Bildadresse',
                'image_url',
                '/images/bluten.png',
                2000
              )}

            </div>

          </details>

        </div>


        {/* PREISE UND TEILNEHMER */}

        <div style={panel}>

          <h2>💰 Preise, Dauer und Teilnehmer</h2>

          <div style={grid}>

            {numberField(
              'Preis pro Person in CHF',
              'price',
              0,
              0.01
            )}

            {numberField(
              'Dauer in Minuten',
              'duration_minutes',
              1
            )}

            {numberField(
              'Minimale Teilnehmerzahl',
              'min_participants',
              1
            )}

            {numberField(
              'Maximale Teilnehmerzahl',
              'max_participants',
              1
            )}

          </div>

          <p style={{ fontSize: '13px' }}>

            Ein Preis von CHF 0.00 bedeutet,
            dass das Angebot kostenlos ist.

          </p>

        </div>


        <div style={panel} id="durchfuehrung">
          <h2>Durchführungsprüfung</h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
            <input
              type="checkbox"
              checked={form.run_warning_days !== null}
              onChange={event => {
                const enabled = event.target.checked;
                setForm(previous => ({
                  ...previous,
                  run_warning_days: enabled ? 7 : null,
                  run_decision_days: enabled ? 5 : null
                }));
                setDirty(true);
              }}
            />
            Mindestteilnahme bei kommenden Terminen prüfen
          </label>
          {form.run_warning_days !== null && <div style={grid}>
            {numberField('Vorwarnung · Tage vor Kursbeginn', 'run_warning_days', 0, 1, 32767)}
            {numberField('Entscheidungsfrist · Tage vor Kursbeginn', 'run_decision_days', 0, 1, 32767)}
          </div>}
          <p>Die Prüfung verwendet die Mindestzahl oben und zeigt im Buchungskalender an, wenn bestätigte Plätze fehlen. Die Fristen zählen nach Schweizer Kalendertagen.</p>
          <Link href="/admin/buchungen/durchfuehrung" prefetch={false}>Übersicht zur Kursdurchführung</Link>
        </div>

        {/* VERANSTALTUNGSORT */}

        <div style={panel}>

          <h2>📍 Veranstaltungsort</h2>

          <label
            style={{
              display: 'block',
              marginBottom: '18px'
            }}
          >

            <strong>Durchführungsart</strong>

            <select
              value={form.location_type}
              onChange={event =>
                update(
                  'location_type',
                  event.target.value
                )
              }
              style={{
                ...field,
                marginTop: '7px'
              }}
            >

              <option value="onsite">
                Vor Ort
              </option>

              <option value="online">
                Online
              </option>

              <option value="hybrid">
                Vor Ort und online
              </option>

            </select>

          </label>

          {textField(
            'Veranstaltungsort',
            'location',
            'z. B. RUNA NATURA Naturatelier'
          )}

        </div>


        {/* BUCHUNGSEINSTELLUNGEN */}

        <div style={panel}>

          <h2>📅 Buchungseinstellungen</h2>

          <label
            style={{
              display: 'block',
              marginBottom: '18px'
            }}
          >

            <strong>Buchungsart</strong>

            <select
              value={form.booking_type}
              onChange={event =>
                update(
                  'booking_type',
                  event.target.value
                )
              }
              style={{
                ...field,
                marginTop: '7px'
              }}
            >

              <option value="fixed_date">
                Veranstaltung mit festen Terminen
              </option>

              <option value="appointment">
                Individuelle Terminvereinbarung
              </option>

              <option value="request">
                Buchung auf Anfrage
              </option>

            </select>

          </label>

          {toggle(
            'Onlinebuchung ermöglichen',
            'booking_enabled'
          )}

          <div id="warteliste">
            {toggle('Warteliste ermöglichen', 'waitlist_enabled')}
            {!isNew && <p><Link href={`/admin/angebote/${id}/warteliste`}>Nachrückregeln bearbeiten</Link></p>}
          </div>

          <div
            style={{
              ...grid,
              marginTop: '20px'
            }}
          >

            {numberField(
              'Buchungsfrist in Stunden',
              'booking_notice_hours'
            )}

            <label style={{ display: 'block' }}>
              <strong>Stornierungsbedingungen</strong>
              <select
                value={form.cancellation_policy}
                onChange={event => update('cancellation_policy', event.target.value as OfferForm['cancellation_policy'])}
                style={{ ...field, marginTop: '7px' }}
              >
                <option value="none">Keine Stornierung durch Kunden möglich</option>
                <option value="deadline">Stornierung innerhalb einer Frist</option>
                <option value="request">Stornierung nur auf Anfrage</option>
              </select>
            </label>
            {form.cancellation_policy === 'deadline' && numberField(
              'Stornierungsfrist in Stunden',
              'cancellation_notice_hours'
            )}
            {form.cancellation_policy !== 'deadline' && (
              <p style={{ fontSize: '13px' }}>
                {form.cancellation_policy === 'none'
                  ? 'Kunden können nicht selbst stornieren. Gesetzliche Ansprüche bleiben vorbehalten.'
                  : 'Stornierungsanfragen werden individuell geprüft.'}
              </p>
            )}

          </div>

          <p style={{ fontSize: '13px' }}>

            Die Einstellungen werden gespeichert.
            Das eigentliche Buchungssystem wird
            in Schritt 31 verbunden.

          </p>

        </div>


        {/* TERMINE UND VERANSTALTUNGEN */}
        {isNew ? (
          <div style={panel}>
            <h2>📅 Termine & Veranstaltungen</h2>
            <p>Speichere zuerst das Angebot, um Termine anzulegen.</p>
          </div>
        ) : (
          <OfferSessions
            key={id}
            offerId={id}
            disabled={busy || dirty || readOnly}
          />
        )}

        {/* ZUSÄTZLICHE INFORMATIONEN */}

        <div style={panel}>

          <h2>🍃 Zusätzliche Informationen</h2>

          {textArea(
            'Voraussetzungen',
            'requirements',
            4
          )}

          {textArea(
            'Im Preis enthalten',
            'included_services',
            4
          )}

          {textArea(
            'Was Teilnehmer mitbringen sollen',
            'what_to_bring',
            4
          )}

        </div>


        {/* SICHTBARKEIT */}

        <div style={panel}>

          <h2>⭐ Sichtbarkeit und Reihenfolge</h2>

          {toggle(
            'Angebot besonders hervorheben',
            'featured'
          )}

          <div style={{ marginTop: '20px' }}>

            {numberField(
              'Sortierreihenfolge',
              'sort_order'
            )}

          </div>

          <p style={{ fontSize: '13px' }}>

            Angebote mit einer kleineren Zahl
            werden später zuerst angezeigt.

          </p>

        </div>


        {/* SUCHMASCHINENOPTIMIERUNG */}

        <div style={panel}>

          <h2>🔍 Suchmaschinenoptimierung</h2>

          {textField(
            'SEO-Titel',
            'seo_title',
            'Titel für Google',
            160
          )}

          {textArea(
            'SEO-Beschreibung',
            'seo_description',
            3,
            320
          )}

          <small>

            Wird später für die öffentliche
            Angebotsseite verwendet.

          </small>

        </div>

      </fieldset>


      {/* ANGEBOTSVORSCHAU */}

      <div style={panel}>

        <h2>👁️ Angebotsvorschau</h2>

        <button
          type="button"
          onClick={() =>
            setPreview(previous => !previous)
          }
          style={button}
        >

          {preview

            ? 'Vorschau schliessen'

            : 'Vorschau anzeigen'}

        </button>

        {preview && (

          <article
            style={{
              background: colors.cream,
              borderRadius: '25px',
              padding: '25px',
              marginTop: '20px',
              textAlign: 'center'
            }}
          >

            {form.image_url &&
              validImage(form.image_url) && (

              <img
                src={form.image_url}
                alt={form.title}
                style={{
                  width: '100%',
                  maxWidth: '320px',
                  maxHeight: '300px',
                  objectFit: 'contain'
                }}
              />

            )}

            <p style={{ color: colors.brown }}>

              {categoryName}

            </p>

            <h2>

              {form.title || 'Dein Angebotstitel'}

            </h2>

            <p>{form.subtitle}</p>

            <p>{form.short_description}</p>

            <div
              style={{
                whiteSpace: 'pre-wrap',
                margin: '20px 0'
              }}
            >
              {form.description}
            </div>

            <h2 style={{ color: colors.olive }}>

              {form.price === 0

                ? 'Kostenlos'

                : Number.isFinite(form.price)

                  ? new Intl.NumberFormat(
                      'de-CH',
                      {
                        style: 'currency',
                        currency: 'CHF'
                      }
                    ).format(form.price)

                  : 'Preis noch offen'}

            </h2>

            <p>

              🕒 {form.duration_minutes} Minuten

            </p>

            <p>

              👥 Max. {form.max_participants}
              {' '}Personen

            </p>

            <p>

              📍 {

                form.location_type === 'online'

                  ? 'Online'

                  : form.location ||
                    'Veranstaltungsort noch offen'

              }

            </p>

            <button
              type="button"
              disabled
              style={{
                ...button,
                opacity: 0.7,
                cursor: 'default'
              }}
            >

              {form.booking_type === 'request'

                ? 'Anfrage senden'

                : 'Jetzt buchen'}

            </button>

            <p style={{ fontSize: '12px' }}>

              Unverbindliche Vorschau –
              noch keine echte Buchung möglich.

            </p>

          </article>

        )}

      </div>


      {/* SPEICHERN UND VERÖFFENTLICHEN */}

      <div
        style={{
          ...panel,
          position: 'sticky',
          bottom: '10px',
          zIndex: 10,
          background: colors.cream,
          boxShadow:
            '0 4px 20px rgba(0,0,0,0.10)'
        }}
      >

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '15px'
          }}
        >

          <button
            type="button"
            disabled={busy || readOnly}
            onClick={() =>
              void saveOffer('draft')
            }
            style={{
              ...button,
              background: 'transparent',
              border: '1px solid #536B32',
              color: colors.olive,
              opacity:
                busy || readOnly ? 0.5 : 1
            }}
          >

            {busy

              ? 'Bitte warten ...'

              : form.status === 'published'

                ? 'In Entwurf zurücksetzen'

                : 'Entwurf speichern'}

          </button>

          <button
            type="button"
            disabled={busy || readOnly}
            onClick={() =>
              void saveOffer('published')
            }
            style={{
              ...button,
              opacity:
                busy || readOnly ? 0.5 : 1
            }}
          >

            {busy

              ? 'Bitte warten ...'

              : form.status === 'published'

                ? 'Änderungen veröffentlichen'

                : 'Angebot veröffentlichen'}

          </button>

          <Link
            href="/admin/angebote"
            onClick={event => {

              if (
                busy ||
                (
                  dirty &&
                  !window.confirm(
                    'Ungespeicherte Änderungen verwerfen?'
                  )
                )
              ) {

                event.preventDefault();

              }

            }}
            style={{
              ...button,
              background: colors.brown
            }}
          >
            Zurück zur Übersicht
          </Link>

        </div>

      </div>


      {/* ABSCHLUSS */}

      <p
        style={{
          textAlign: 'center',
          fontSize: '13px',
          color: colors.olive
        }}
      >
        RUNA NATURA · Angebotsverwaltung
      </p>

    </section>

  );

}
