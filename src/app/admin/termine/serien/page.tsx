
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../../../../lib/supabase/client';

type Frequency = 'daily' | 'weekly' | 'monthly';

type MonthlyMode =
  'day_of_month' | 'weekday_of_month';

type Offer = {
  id: string;
  title: string;
  status: string;
  location: string | null;
  price: number;
  duration_minutes: number;
  min_participants: number;
  max_participants: number;
  booking_notice_hours: number;
};

type Recurrence = {
  id: string;
  offer_id: string;
  title: string | null;
  frequency: Frequency;
  interval_count: number;
  weekdays: number[];
  start_date: string;
  end_date: string | null;
  start_time: string;
  duration_minutes: number;
  monthly_mode: MonthlyMode;
  monthly_day: number | null;
  monthly_week: number | null;
  monthly_weekday: number | null;
  max_occurrences: number | null;
  active: boolean;
  session_status: string;
  generated_until: string | null;
  last_generated_at: string | null;
};

type PreviewItem = {
  occurrence_number: number;
  session_date: string;
  starts_at: string;
  ends_at: string;
};

type SeriesForm = {
  offer_id: string;
  title: string;
  frequency: Frequency;
  interval_count: number;
  weekdays: number[];
  start_date: string;
  end_date: string;
  start_time: string;
  duration_minutes: number;
  monthly_mode: MonthlyMode;
  monthly_day: number;
  monthly_week: number;
  monthly_weekday: number;
  max_occurrences: string;
  location: string;
  max_participants: number;
  price_override: string;
  booking_notice_hours: number;
  booking_open_days: string;
  internal_notes: string;
  session_status: 'draft' | 'scheduled';
};

const timezone = 'Europe/Zurich';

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
  color: colors.green,
  fontFamily: 'inherit',
  fontSize: '14px',
  marginTop: '7px'
};

const button: CSSProperties = {
  display: 'inline-block',
  background: colors.olive,
  color: '#FFFFFF',
  border: 'none',
  borderRadius: '25px',
  padding: '12px 22px',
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

const dangerButton: CSSProperties = {
  ...secondaryButton,
  color: '#A13B30',
  borderColor: '#A13B30'
};

const grid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    'repeat(auto-fit,minmax(min(100%,230px),1fr))',
  gap: '18px'
};

const weekdays = [
  { id: 1, short: 'Mo', name: 'Montag' },
  { id: 2, short: 'Di', name: 'Dienstag' },
  { id: 3, short: 'Mi', name: 'Mittwoch' },
  { id: 4, short: 'Do', name: 'Donnerstag' },
  { id: 5, short: 'Fr', name: 'Freitag' },
  { id: 6, short: 'Sa', name: 'Samstag' },
  { id: 7, short: 'So', name: 'Sonntag' }
];

const monthlyWeeks = [
  { value: 1, label: 'Erster' },
  { value: 2, label: 'Zweiter' },
  { value: 3, label: 'Dritter' },
  { value: 4, label: 'Vierter' },
  { value: 5, label: 'Fünfter' },
  { value: -1, label: 'Letzter' }
];


// ============================================
// HILFSFUNKTIONEN
// ============================================

function swissToday() {

  const parts = new Intl.DateTimeFormat(
    'en-GB',
    {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }
  ).formatToParts(new Date());

  const get = (type: string) =>
    parts.find(item => item.type === type)
      ?.value || '';

  return `${get('year')}-${get('month')}-${get('day')}`;

}

function addDays(date: string, days: number) {

  const value = new Date(`${date}T12:00:00Z`);

  value.setUTCDate(
    value.getUTCDate() + days
  );

  return value.toISOString().slice(0, 10);

}

function emptyForm(): SeriesForm {

  const today = swissToday();

  return {
    offer_id: '',
    title: '',
    frequency: 'weekly',
    interval_count: 1,
    weekdays: [3],
    start_date: today,
    end_date: addDays(today, 90),
    start_time: '18:00',
    duration_minutes: 60,
    monthly_mode: 'day_of_month',
    monthly_day: 1,
    monthly_week: 1,
    monthly_weekday: 6,
    max_occurrences: '',
    location: '',
    max_participants: 1,
    price_override: '',
    booking_notice_hours: 24,
    booking_open_days: '',
    internal_notes: '',
    session_status: 'draft'
  };

}

function formatDate(value: string) {

  return new Intl.DateTimeFormat(
    'de-CH',
    {
      timeZone: timezone,
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }
  ).format(new Date(value));

}

function formatCalendarDate(value: string) {

  return new Intl.DateTimeFormat(
    'de-CH',
    {
      timeZone: 'UTC',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }
  ).format(
    new Date(`${value}T12:00:00Z`)
  );

}

function formatTime(value: string) {

  return new Intl.DateTimeFormat(
    'de-CH',
    {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }
  ).format(new Date(value));

}

function formatPrice(value: number) {

  return Number(value) === 0
    ? 'Kostenlos'
    : new Intl.NumberFormat(
        'de-CH',
        {
          style: 'currency',
          currency: 'CHF'
        }
      ).format(Number(value));

}

function errorMessage(
  error: unknown,
  fallback: string
) {

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error
  ) {

    return String(error.message);

  }

  return fallback;

}

function describeRecurrence(
  series: Recurrence
) {

  const interval = series.interval_count;

  if (series.frequency === 'daily') {

    return interval === 1
      ? 'Täglich'
      : `Alle ${interval} Tage`;

  }

  if (series.frequency === 'weekly') {

    const days = weekdays
      .filter(day =>
        series.weekdays.includes(day.id)
      )
      .map(day => day.name)
      .join(', ');

    return `${
      interval === 1
        ? 'Wöchentlich'
        : `Alle ${interval} Wochen`
    } · ${days}`;

  }

  const base = interval === 1
    ? 'Monatlich'
    : `Alle ${interval} Monate`;

  if (
    series.monthly_mode ===
    'weekday_of_month'
  ) {

    const week = monthlyWeeks.find(
      item =>
        item.value === series.monthly_week
    )?.label || '';

    const day = weekdays.find(
      item =>
        item.id === series.monthly_weekday
    )?.name || '';

    return `${base} · ${week} ${day}`;

  }

  return `${base} · Am ${
    series.monthly_day ||
    Number(series.start_date.slice(8, 10))
  }. Tag`;

}


// ============================================
// HAUPTKOMPONENTE
// ============================================

export default function RecurrencesPage() {

  const [supabase] = useState(
    () => createClient()
  );

  const [offers, setOffers] =
    useState<Offer[]>([]);

  const [series, setSeries] =
    useState<Recurrence[]>([]);

  const [form, setForm] =
    useState<SeriesForm>(emptyForm);

  const [preview, setPreview] =
    useState<PreviewItem[]>([]);

  const [previewReady, setPreviewReady] =
    useState(false);

  const [previewLimit, setPreviewLimit] =
    useState(20);

  const [loading, setLoading] =
    useState(true);

  const [authorized, setAuthorized] =
    useState(false);

  const [ready, setReady] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const [editorOpen, setEditorOpen] =
    useState(false);

  const [dirty, setDirty] =
    useState(false);

  const [message, setMessage] =
    useState('');

  const [messageError, setMessageError] =
    useState(false);

  const [search, setSearch] =
    useState('');

  const [statusFilter, setStatusFilter] =
    useState('all');

  const [offerFilter, setOfferFilter] =
    useState('all');

  const selectedOffer = offers.find(
    offer => offer.id === form.offer_id
  );


// ============================================
// DATEN LADEN
// ============================================

  async function loadData(): Promise<boolean> {

    setLoading(true);
    setReady(false);

    try {

      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser();

      if (authError || !user) {

        setAuthorized(false);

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

        setAuthorized(false);

        throw new Error(
          'Keine Administratorberechtigung.'
        );

      }

      setAuthorized(true);

      const offerResult = await supabase
        .from('offers')
        .select(
          'id,title,status,location,price,duration_minutes,min_participants,max_participants,booking_notice_hours'
        )
        .order('title');

      if (offerResult.error) {
        throw offerResult.error;
      }

      const allSeries: Recurrence[] = [];

      const pageSize = 200;

      let offset = 0;

      while (true) {

        const result = await supabase
          .from('offer_recurrences')
          .select('*')
          .order('created_at', {
            ascending: false
          })
          .order('id')
          .range(
            offset,
            offset + pageSize - 1
          );

        if (result.error) {
          throw result.error;
        }

        const rows = result.data || [];

        allSeries.push(...rows);

        if (rows.length < pageSize) {
          break;
        }

        offset += pageSize;

      }

      setOffers(offerResult.data || []);
      setSeries(allSeries);
      setReady(true);

      return true;

    } catch (error) {

      console.error(error);

      setMessage(
        errorMessage(
          error,
          'Terminserien konnten nicht geladen werden.'
        )
      );

      setMessageError(true);

      return false;

    } finally {

      setLoading(false);

    }

  }

  useEffect(() => {
    void loadData();
  }, []);

  const [contextApplied, setContextApplied] = useState(false);
  const [returnOffer, setReturnOffer] = useState('');
  useEffect(() => {
    if (!ready || loading || contextApplied) return;
    setContextApplied(true);
    const query = new URLSearchParams(window.location.search);
    const requested = query.get('offer');
    const offer = offers.find(item => item.id === requested);
    if (!offer) return;
    setReturnOffer(offer.id);
    setOfferFilter(offer.id);
    if (query.get('new') === '1' && offer.status !== 'archived') newSeries(offer.id);
  }, [ready, loading, contextApplied, offers]);



// ============================================
// UNGESPEICHERTE ÄNDERUNGEN
// ============================================

  useEffect(() => {

    function beforeUnload(
      event: BeforeUnloadEvent
    ) {

      if (!dirty) return;

      event.preventDefault();
      event.returnValue = '';

    }

    window.addEventListener(
      'beforeunload',
      beforeUnload
    );

    return () => {

      window.removeEventListener(
        'beforeunload',
        beforeUnload
      );

    };

  }, [dirty]);


// ============================================
// FORMULAR AKTUALISIEREN
// ============================================

  function update<K extends keyof SeriesForm>(
    key: K,
    value: SeriesForm[K]
  ) {

    setForm(previous => ({
      ...previous,
      [key]: value
    }));

    setDirty(true);
    setPreviewReady(false);
    setPreview([]);
    setMessage('');

  }

  function selectOffer(id: string) {

    const offer = offers.find(
      item => item.id === id
    );

    if (!offer) {

      update('offer_id', '');
      return;

    }

    setForm(previous => ({
      ...previous,
      offer_id: id,
      title: `${offer.title} – Terminserie`,
      location: offer.location || '',
      duration_minutes:
        offer.duration_minutes,
      max_participants:
        offer.max_participants,
      booking_notice_hours:
        offer.booking_notice_hours,
      price_override: '',
      session_status: 'draft'
    }));

    setDirty(true);
    setPreviewReady(false);
    setPreview([]);
    setMessage('');

  }

  function toggleWeekday(day: number) {

    update(
      'weekdays',
      form.weekdays.includes(day)
        ? form.weekdays.filter(
            item => item !== day
          )
        : [...form.weekdays, day]
            .sort((a, b) => a - b)
    );

  }


// ============================================
// NEUE TERMINserie
// ============================================

  function newSeries(preferredId?: string) {

    if (busy) return;

    if (
      dirty &&
      !window.confirm(
        'Ungespeicherte Änderungen verwerfen?'
      )
    ) return;

    const offer = offers.find(item => item.id === preferredId && item.status !== 'archived') ||
      offers.find(item => item.status !== 'archived');

    if (!offer) {

      setMessage(
        'Bitte erstelle zuerst ein Angebot.'
      );

      setMessageError(true);

      return;

    }

    setForm({
      ...emptyForm(),
      offer_id: offer.id,
      title: `${offer.title} – Terminserie`,
      location: offer.location || '',
      duration_minutes:
        offer.duration_minutes,
      max_participants:
        offer.max_participants,
      booking_notice_hours:
        offer.booking_notice_hours
    });

    setPreview([]);
    setPreviewReady(false);
    setPreviewLimit(20);
    setEditorOpen(true);
    setDirty(false);
    setMessage('');

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });

  }

  function closeEditor() {

    if (busy) return;

    if (
      dirty &&
      !window.confirm(
        'Ungespeicherte Änderungen verwerfen?'
      )
    ) return;

    setEditorOpen(false);
    setDirty(false);
    setPreview([]);
    setPreviewReady(false);
    setForm(emptyForm());

  }


// ============================================
// FORMULAR VALIDIEREN
// ============================================

  function validate() {

    if (
      !selectedOffer ||
      selectedOffer.status === 'archived'
    ) {

      throw new Error(
        'Bitte ein gültiges Angebot auswählen.'
      );

    }

    if (!form.title.trim()) {

      throw new Error(
        'Bitte einen Namen für die Terminserie eingeben.'
      );

    }

    if (
      !form.start_date ||
      !form.end_date ||
      form.start_date < swissToday() ||
      form.end_date < form.start_date
    ) {

      throw new Error(
        'Bitte den Datumsbereich überprüfen.'
      );

    }

    const days = (
      Date.parse(form.end_date) -
      Date.parse(form.start_date)
    ) / 86400000;

    if (
      !Number.isFinite(days) ||
      days > 730
    ) {

      throw new Error(
        'Der Zeitraum darf maximal 730 Tage umfassen.'
      );

    }

    if (
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/
        .test(form.start_time)
    ) {

      throw new Error(
        'Bitte eine gültige Uhrzeit eingeben.'
      );

    }

    if (
      !Number.isInteger(form.interval_count) ||
      form.interval_count < 1 ||
      form.interval_count > 52
    ) {

      throw new Error(
        'Das Wiederholungsintervall ist ungültig.'
      );

    }

    if (
      !Number.isInteger(form.duration_minutes) ||
      form.duration_minutes < 1 ||
      form.duration_minutes > 10080
    ) {

      throw new Error(
        'Die Veranstaltungsdauer ist ungültig.'
      );

    }

    if (
      form.frequency === 'weekly' &&
      form.weekdays.length === 0
    ) {

      throw new Error(
        'Bitte mindestens einen Wochentag auswählen.'
      );

    }

    if (
      form.frequency === 'monthly' &&
      form.monthly_mode === 'day_of_month' &&
      (
        !Number.isInteger(form.monthly_day) ||
        form.monthly_day < 1 ||
        form.monthly_day > 31
      )
    ) {

      throw new Error(
        'Bitte einen Kalendertag zwischen 1 und 31 auswählen.'
      );

    }

    if (
      !Number.isInteger(form.max_participants) ||
      form.max_participants <
        selectedOffer.min_participants ||
      form.max_participants >
        selectedOffer.max_participants ||
      form.max_participants > 10000
    ) {

      throw new Error(
        `Die Teilnehmerzahl muss zwischen ${
          selectedOffer.min_participants
        } und ${
          Math.min(
            selectedOffer.max_participants,
            10000
          )
        } liegen.`
      );

    }

    if (form.max_occurrences !== '') {

      const count =
        Number(form.max_occurrences);

      if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 500
      ) {

        throw new Error(
          'Es sind maximal 500 Wiederholungen erlaubt.'
        );

      }

    }

    if (form.price_override !== '') {

      const price =
        Number(form.price_override);

      if (
        !Number.isFinite(price) ||
        price < 0 ||
        price > 99999999.99 ||
        Math.abs(
          price * 100 -
          Math.round(price * 100)
        ) > 0.000001
      ) {

        throw new Error(
          'Bitte einen gültigen Preis eingeben.'
        );

      }

    }

    if (
      !Number.isInteger(
        form.booking_notice_hours
      ) ||
      form.booking_notice_hours < 0 ||
      form.booking_notice_hours > 8760
    ) {

      throw new Error(
        'Die Buchungsfrist ist ungültig.'
      );

    }

    if (form.booking_open_days !== '') {

      const days =
        Number(form.booking_open_days);

      if (
        !Number.isInteger(days) ||
        days < 1 ||
        days > 365 ||
        days * 24 <=
          form.booking_notice_hours
      ) {

        throw new Error(
          'Der Buchungsbeginn muss vor dem Buchungsschluss liegen.'
        );

      }

    }

    if (
      form.session_status === 'scheduled' &&
      selectedOffer.status !== 'published'
    ) {

      throw new Error(
        'Bitte veröffentliche zuerst das Angebot.'
      );

    }

  }


// ============================================
// VORSCHAU-PARAMETER
// ============================================

  function previewParameters() {

    return {

      p_start_date: form.start_date,

      p_end_date: form.end_date,

      p_start_time: form.start_time,

      p_duration_minutes:
        form.duration_minutes,

      p_frequency: form.frequency,

      p_interval_count:
        form.interval_count,

      p_weekdays:
        form.frequency === 'weekly'
          ? form.weekdays
          : [],

      p_monthly_mode:
        form.monthly_mode,

      p_monthly_day:
        form.frequency === 'monthly' &&
        form.monthly_mode === 'day_of_month'
          ? form.monthly_day
          : null,

      p_monthly_week:
        form.frequency === 'monthly' &&
        form.monthly_mode === 'weekday_of_month'
          ? form.monthly_week
          : null,

      p_monthly_weekday:
        form.frequency === 'monthly' &&
        form.monthly_mode === 'weekday_of_month'
          ? form.monthly_weekday
          : null,

      p_max_occurrences:
        form.max_occurrences === ''
          ? null
          : Number(form.max_occurrences)

    };

  }


// ============================================
// TERMINVORSCHAU LADEN
// ============================================

  async function calculatePreview() {

    if (busy || !authorized || !ready) return;

    setBusy(true);
    setMessage('');
    setMessageError(false);
    setPreviewReady(false);
    setPreview([]);

    try {

      validate();

      const { data, error } =
        await supabase.rpc(
          'preview_offer_recurrence',
          previewParameters()
        );

      if (error) throw error;

      const rows: PreviewItem[] = data || [];

      const future = rows.filter(
        item =>
          Date.parse(item.starts_at) > Date.now()
      );

      if (future.length === 0) {

        throw new Error(
          'Keine zukünftigen Termine gefunden.'
        );

      }

      setPreview(future);
      setPreviewReady(true);
      setPreviewLimit(20);

      setMessage(
        `${future.length} zukünftige Termine berechnet.`
      );

    } catch (error) {

      console.error(error);

      setMessage(
        errorMessage(
          error,
          'Die Vorschau konnte nicht erstellt werden.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// TERMINserie SPEICHERN
// ============================================

  async function saveSeries() {

    if (
      busy ||
      !authorized ||
      !ready ||
      !previewReady
    ) return;

    try {

      validate();

    } catch (error) {

      setMessage(
        errorMessage(
          error,
          'Bitte überprüfe die Einstellungen.'
        )
      );

      setMessageError(true);

      return;

    }

    if (
      !window.confirm(
        `Möchtest du diese Terminserie mit ${preview.length} vorgesehenen Terminen erstellen?`
      )
    ) return;

    setBusy(true);
    setMessage('');
    setMessageError(false);

    try {

      const params = previewParameters();

      const settings = {

        offer_id: form.offer_id,

        title: form.title.trim(),

        frequency: form.frequency,

        interval_count:
          form.interval_count,

        weekdays: params.p_weekdays,

        start_date: form.start_date,

        end_date: form.end_date,

        start_time: form.start_time,

        duration_minutes:
          form.duration_minutes,

        monthly_mode:
          form.monthly_mode,

        monthly_day:
          params.p_monthly_day,

        monthly_week:
          params.p_monthly_week,

        monthly_weekday:
          params.p_monthly_weekday,

        max_occurrences:
          params.p_max_occurrences,

        location:
          form.location.trim() || null,

        max_participants:
          form.max_participants,

        price_override:
          form.price_override === ''
            ? null
            : Number(form.price_override),

        booking_notice_hours:
          form.booking_notice_hours,

        booking_open_days:
          form.booking_open_days === ''
            ? null
            : Number(form.booking_open_days),

        internal_notes:
          form.internal_notes.trim() || null,

        session_status:
          form.session_status

      };

      const { data, error } =
        await supabase.rpc(
          'create_offer_recurrence',
          {
            p_settings: settings
          }
        );

      if (error) throw error;

      const created =
        Number(data?.created || 0);

      setDirty(false);
      setEditorOpen(false);
      setPreview([]);
      setPreviewReady(false);
      setForm(emptyForm());

      const refreshed = await loadData();

      setMessage(
        refreshed
          ? `Terminserie erfolgreich erstellt. ${created} Einzeltermine wurden gespeichert.`
          : `Terminserie mit ${created} Terminen gespeichert. Bitte lade die Übersicht neu.`
      );

      setMessageError(!refreshed);

    } catch (error) {

      console.error(error);

      setMessage(
        errorMessage(
          error,
          'Die Terminserie konnte nicht gespeichert werden.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// TERMINserie DEAKTIVIEREN
// ============================================

  async function deactivateSeries(
    item: Recurrence,
    cancelFuture: boolean
  ) {

    if (
      busy ||
      editorOpen ||
      !authorized ||
      !ready
    ) return;

    const confirmed = window.confirm(

      cancelFuture

        ? 'Terminserie deaktivieren und alle zukünftigen geplanten Termine sowie Entwürfe absagen?'

        : 'Terminserie deaktivieren? Bestehende Termine bleiben erhalten.'

    );

    if (!confirmed) return;

    setBusy(true);
    setMessage('');
    setMessageError(false);

    try {

      const { data, error } =
        await supabase.rpc(
          'deactivate_offer_recurrence',
          {
            p_recurrence_id: item.id,
            p_cancel_future: cancelFuture
          }
        );

      if (error) throw error;

      const refreshed = await loadData();

      setMessage(
        `Terminserie deaktiviert. ${
          Number(data || 0)
        } Termine abgesagt.${
          refreshed
            ? ''
            : ' Bitte Übersicht neu laden.'
        }`
      );

      setMessageError(!refreshed);

    } catch (error) {

      setMessage(
        errorMessage(
          error,
          'Deaktivierung fehlgeschlagen.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// TERMINserie REAKTIVIEREN
// ============================================

  async function reactivateSeries(
    item: Recurrence
  ) {

    if (
      busy ||
      editorOpen ||
      !authorized ||
      !ready
    ) return;

    if (
      !window.confirm(
        'Terminserie reaktivieren? Abgesagte Termine bleiben abgesagt.'
      )
    ) return;

    setBusy(true);
    setMessage('');
    setMessageError(false);

    try {

      const { error } =
        await supabase.rpc(
          'reactivate_offer_recurrence',
          {
            p_recurrence_id: item.id
          }
        );

      if (error) throw error;

      const refreshed = await loadData();

      setMessage(
        refreshed
          ? 'Terminserie erfolgreich reaktiviert.'
          : 'Terminserie reaktiviert. Bitte Übersicht neu laden.'
      );

      setMessageError(!refreshed);

    } catch (error) {

      setMessage(
        errorMessage(
          error,
          'Reaktivierung fehlgeschlagen.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// FEHLENDE TERMINE GENERIEREN
// ============================================

  async function generateMissing(
    item: Recurrence
  ) {

    if (
      busy ||
      editorOpen ||
      !item.active ||
      !authorized ||
      !ready
    ) return;

    if (
      !window.confirm(
        'Fehlende Termine innerhalb dieser Terminserie generieren? Bestehende und abgesagte Termine bleiben unverändert.'
      )
    ) return;

    setBusy(true);
    setMessage('');
    setMessageError(false);

    try {

      const { data, error } =
        await supabase.rpc(
          'generate_offer_recurrence',
          {
            p_recurrence_id: item.id,
            p_until: item.end_date
          }
        );

      if (error) throw error;

      const refreshed = await loadData();

      setMessage(

        `${Number(data?.created || 0)} neue Termine erstellt. ` +

        `${Number(data?.skipped || 0)} bestehende Termine übersprungen. ` +

        `${Number(data?.past || 0)} vergangene Termine übersprungen.` +

        (
          refreshed
            ? ''
            : ' Bitte Übersicht neu laden.'
        )

      );

      setMessageError(!refreshed);

    } catch (error) {

      setMessage(
        errorMessage(
          error,
          'Termingenerierung fehlgeschlagen.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// FORMULARFELDER
// ============================================

  function numberField(
    label: string,
    key:
      | 'interval_count'
      | 'duration_minutes'
      | 'max_participants'
      | 'booking_notice_hours'
      | 'monthly_day',
    min: number,
    max: number
  ) {

    return (

      <label>

        <strong>{label}</strong>

        <input
          type="number"
          min={min}
          max={max}
          step={1}
          value={
            Number.isFinite(form[key])
              ? form[key]
              : ''
          }
          onChange={event =>
            update(
              key,
              event.target.valueAsNumber
            )
          }
          style={field}
        />

      </label>

    );

  }


// ============================================
// STATISTIKEN UND FILTER
// ============================================

  const activeCount = series.filter(
    item => item.active
  ).length;

  const inactiveCount = series.filter(
    item => !item.active
  ).length;

  const filteredSeries = series.filter(
    item => {

      const offer = offers.find(
        offer => offer.id === item.offer_id
      );

      const searchText = [
        item.title,
        offer?.title,
        describeRecurrence(item)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return (

        searchText.includes(
          search.trim().toLowerCase()
        )

        &&

        (
          statusFilter === 'all' ||
          (
            statusFilter === 'active' &&
            item.active
          ) ||
          (
            statusFilter === 'inactive' &&
            !item.active
          )
        )

        &&

        (
          offerFilter === 'all' ||
          item.offer_id === offerFilter
        )

      );

    }
  );


// ============================================
// LADEANZEIGE UND ZUGRIFF
// ============================================

  if (loading) {

    return (

      <section style={panel}>
        <h2>Terminserien werden geladen ...</h2>
      </section>

    );

  }

  if (!authorized || !ready) {

    return (

      <section style={panel}>

        <h1>
          {!authorized
            ? 'Zugriff verweigert'
            : 'Terminserien nicht verfügbar'}
        </h1>

        <p>{message}</p>

        {authorized ? (

          <button
            type="button"
            onClick={() => void loadData()}
            style={button}
          >
            Erneut versuchen
          </button>

        ) : (

          <Link
            href="/admin/login"
            style={button}
          >
            Zur Anmeldung
          </Link>

        )}

      </section>

    );

  }


// ============================================
// DARSTELLUNG
// ============================================

  return (

    <section
      style={{
        maxWidth: '1250px',
        margin: '25px auto',
        color: colors.green
      }}
    >

      {/* KOPFBEREICH */}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '20px',
          marginBottom: '25px'
        }}
      >

        <div>

          <Link
            href={returnOffer ? `/admin/angebote/${returnOffer}` : "/admin/termine"}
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
            {returnOffer ? "← Zum Angebot" : "← Zur Terminverwaltung"}
          </Link>

          <h1
            style={{
              fontSize: 'clamp(26px,4vw,40px)',
              marginTop: '15px'
            }}
          >
            Wiederkehrende Termine
          </h1>

          <p>
            Erstelle und verwalte deine
            wiederkehrenden Coachings,
            Workshops und Veranstaltungen.
          </p>

        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => newSeries(offerFilter === 'all' ? undefined : offerFilter)}
          style={button}
        >
          + Neue Terminserie
        </button>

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


      {/* TERMINSerien-EDITOR */}

      {editorOpen && (

        <div style={panel}>

          <h2>↻ Neue Terminserie erstellen</h2>

          <fieldset
            disabled={busy}
            style={{
              border: 'none',
              padding: 0,
              margin: 0,
              minWidth: 0
            }}
          >

            {/* ANGEBOT */}

            <h3>🌿 Allgemeine Informationen</h3>

            <label
              style={{
                display: 'block',
                marginBottom: '18px'
              }}
            >

              <strong>Angebot *</strong>

              <select
                value={form.offer_id}
                onChange={event =>
                  selectOffer(event.target.value)
                }
                style={field}
              >

                <option value="">
                  Angebot auswählen
                </option>

                {offers
                  .filter(
                    offer =>
                      offer.status !== 'archived'
                  )
                  .map(offer => (

                    <option
                      key={offer.id}
                      value={offer.id}
                    >

                      {offer.title}

                      {offer.status === 'draft'
                        ? ' (Entwurf)'
                        : ''}

                    </option>

                  ))}

              </select>

            </label>

            <label style={{ display: 'block' }}>

              <strong>Name der Terminserie *</strong>

              <input
                type="text"
                maxLength={250}
                value={form.title}
                onChange={event =>
                  update(
                    'title',
                    event.target.value
                  )
                }
                placeholder="z. B. Naturworkshop jeden Mittwoch"
                style={field}
              />

            </label>


            {/* WIEDERHOLUNG */}

            <h3 style={{ marginTop: '30px' }}>
              ↻ Wiederholung
            </h3>

            <div style={grid}>

              {([
                {
                  id: 'daily',
                  label: 'Täglich',
                  description: 'Jeden Tag'
                },
                {
                  id: 'weekly',
                  label: 'Wöchentlich',
                  description: 'Bestimmte Wochentage'
                },
                {
                  id: 'monthly',
                  label: 'Monatlich',
                  description: 'Bestimmte Tage im Monat'
                }
              ] as const).map(item => (

                <button
                  type="button"
                  key={item.id}
                  aria-pressed={
                    form.frequency === item.id
                  }
                  onClick={() =>
                    update(
                      'frequency',
                      item.id
                    )
                  }
                  style={{
                    border:
                      form.frequency === item.id
                        ? '2px solid #536B32'
                        : '2px solid #DDE2D0',
                    background:
                      form.frequency === item.id
                        ? colors.light
                        : '#FFFFFF',
                    borderRadius: '18px',
                    padding: '20px',
                    color: colors.green,
                    fontFamily: 'inherit',
                    cursor: 'pointer'
                  }}
                >

                  <strong>{item.label}</strong>

                  <div
                    style={{
                      fontSize: '12px',
                      marginTop: '8px'
                    }}
                  >
                    {item.description}
                  </div>

                </button>

              ))}

            </div>

            <div style={{ marginTop: '20px' }}>

              {numberField(
                form.frequency === 'daily'
                  ? 'Wiederholung alle X Tage'
                  : form.frequency === 'weekly'
                    ? 'Wiederholung alle X Wochen'
                    : 'Wiederholung alle X Monate',
                'interval_count',
                1,
                52
              )}

            </div>


            {/* WOCHENTAGE */}

            {form.frequency === 'weekly' && (

              <div style={{ marginTop: '22px' }}>

                <strong>Wochentage auswählen</strong>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    marginTop: '12px'
                  }}
                >

                  {weekdays.map(day => (

                    <button
                      type="button"
                      key={day.id}
                      aria-label={day.name}
                      aria-pressed={
                        form.weekdays.includes(day.id)
                      }
                      onClick={() =>
                        toggleWeekday(day.id)
                      }
                      style={{
                        ...(
                          form.weekdays.includes(day.id)
                            ? button
                            : secondaryButton
                        ),
                        minWidth: '48px',
                        padding: '12px'
                      }}
                    >
                      {day.short}
                    </button>

                  ))}

                </div>

                <p style={{ fontSize: '13px' }}>
                  Die Wiederholungswochen beginnen
                  jeweils am Montag.
                </p>

              </div>

            )}


            {/* MONATLICHE WIEDERHOLUNG */}

            {form.frequency === 'monthly' && (

              <div style={{ marginTop: '22px' }}>

                <label>

                  <strong>
                    Monatliche Wiederholungsart
                  </strong>

                  <select
                    value={form.monthly_mode}
                    onChange={event =>
                      update(
                        'monthly_mode',
                        event.target.value as MonthlyMode
                      )
                    }
                    style={field}
                  >

                    <option value="day_of_month">
                      Gleicher Kalendertag
                    </option>

                    <option value="weekday_of_month">
                      Bestimmter Wochentag im Monat
                    </option>

                  </select>

                </label>

                {form.monthly_mode ===
                  'day_of_month' ? (

                  <div style={{ marginTop: '18px' }}>

                    {numberField(
                      'Kalendertag im Monat',
                      'monthly_day',
                      1,
                      31
                    )}

                    <p style={{ fontSize: '13px' }}>
                      Existiert dieser Kalendertag
                      in einem Monat nicht, wird
                      der Monat übersprungen.
                    </p>

                  </div>

                ) : (

                  <div
                    style={{
                      ...grid,
                      marginTop: '18px'
                    }}
                  >

                    <label>

                      <strong>Woche im Monat</strong>

                      <select
                        value={form.monthly_week}
                        onChange={event =>
                          update(
                            'monthly_week',
                            Number(event.target.value)
                          )
                        }
                        style={field}
                      >

                        {monthlyWeeks.map(item => (

                          <option
                            key={item.value}
                            value={item.value}
                          >
                            {item.label}
                          </option>

                        ))}

                      </select>

                    </label>

                    <label>

                      <strong>Wochentag</strong>

                      <select
                        value={form.monthly_weekday}
                        onChange={event =>
                          update(
                            'monthly_weekday',
                            Number(event.target.value)
                          )
                        }
                        style={field}
                      >

                        {weekdays.map(day => (

                          <option
                            key={day.id}
                            value={day.id}
                          >
                            {day.name}
                          </option>

                        ))}

                      </select>

                    </label>

                  </div>

                )}

              </div>

            )}


            {/* ZEITRAUM */}

            <h3 style={{ marginTop: '30px' }}>
              📅 Zeitraum und Uhrzeit
            </h3>

            <div style={grid}>

              <label>

                <strong>Startdatum *</strong>

                <input
                  type="date"
                  min={swissToday()}
                  value={form.start_date}
                  onChange={event =>
                    update(
                      'start_date',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

              <label>

                <strong>Enddatum *</strong>

                <input
                  type="date"
                  min={form.start_date}
                  value={form.end_date}
                  onChange={event =>
                    update(
                      'end_date',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

              <label>

                <strong>Beginn *</strong>

                <input
                  type="time"
                  value={form.start_time}
                  onChange={event =>
                    update(
                      'start_time',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

              {numberField(
                'Dauer in Minuten',
                'duration_minutes',
                1,
                10080
              )}

              <label>

                <strong>
                  Maximale Anzahl Termine
                </strong>

                <input
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={form.max_occurrences}
                  placeholder="Bis zum Enddatum"
                  onChange={event =>
                    update(
                      'max_occurrences',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

            </div>

            <p style={{ fontSize: '13px' }}>
              Zeitzone: Schweiz (Europe/Zurich).
              Maximal 500 Termine innerhalb
              von 730 Tagen.
            </p>


            {/* VERANSTALTUNGSORT */}

            <h3 style={{ marginTop: '30px' }}>
              📍 Veranstaltungsort
            </h3>

            <input
              type="text"
              aria-label="Veranstaltungsort"
              maxLength={250}
              value={form.location}
              onChange={event =>
                update(
                  'location',
                  event.target.value
                )
              }
              placeholder="Standardort des Angebots"
              style={field}
            />


            {/* PREISE UND TEILNEHMER */}

            <h3 style={{ marginTop: '30px' }}>
              💰 Preise und Teilnehmer
            </h3>

            <div style={grid}>

              {numberField(
                'Maximale Teilnehmerzahl',
                'max_participants',
                selectedOffer?.min_participants || 1,
                Math.min(
                  selectedOffer?.max_participants || 10000,
                  10000
                )
              )}

              <label>

                <strong>
                  Individueller Preis in CHF
                </strong>

                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.price_override}
                  placeholder={
                    selectedOffer
                      ? String(selectedOffer.price)
                      : 'Standardpreis'
                  }
                  onChange={event =>
                    update(
                      'price_override',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

            </div>

            {selectedOffer && (

              <p style={{ fontSize: '13px' }}>

                Standardpreis:
                {' '}

                <strong>
                  {formatPrice(selectedOffer.price)}
                </strong>

                {' '}

                pro Person.

                Ein leeres Preisfeld übernimmt
                den Standardpreis.

                CHF 0.00 bedeutet kostenlos.

              </p>

            )}


            {/* BUCHUNGSEINSTELLUNGEN */}

            <h3 style={{ marginTop: '30px' }}>
              📅 Buchungseinstellungen
            </h3>

            <div style={grid}>

              {numberField(
                'Buchungsschluss – Stunden vorher',
                'booking_notice_hours',
                0,
                8760
              )}

              <label>

                <strong>
                  Buchungsbeginn – Tage vorher
                </strong>

                <input
                  type="number"
                  min={1}
                  max={365}
                  step={1}
                  value={form.booking_open_days}
                  placeholder="Keine Begrenzung"
                  onChange={event =>
                    update(
                      'booking_open_days',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

            </div>

            <p style={{ fontSize: '13px' }}>
              Die Buchungsfristen werden für
              jeden Einzeltermin automatisch
              berechnet. Ein Tag entspricht
              dabei 24 Stunden.
            </p>


            {/* INTERNE NOTIZEN */}

            <h3 style={{ marginTop: '30px' }}>
              🔒 Interne Notizen
            </h3>

            <textarea
              aria-label="Interne Notizen"
              rows={5}
              maxLength={10000}
              value={form.internal_notes}
              onChange={event =>
                update(
                  'internal_notes',
                  event.target.value
                )
              }
              placeholder="Material, Vorbereitung und organisatorische Hinweise ..."
              style={{
                ...field,
                resize: 'vertical'
              }}
            />


            {/* TERMINSTATUS */}

            <h3 style={{ marginTop: '30px' }}>
              Status der Einzeltermine
            </h3>

            <label>

              <strong>Termine erstellen als</strong>

              <select
                value={form.session_status}
                onChange={event =>
                  update(
                    'session_status',
                    event.target.value as
                      'draft' | 'scheduled'
                  )
                }
                style={field}
              >

                <option value="draft">
                  Entwurf
                </option>

                <option
                  value="scheduled"
                  disabled={
                    selectedOffer?.status !==
                    'published'
                  }
                >
                  Geplant
                </option>

              </select>

            </label>

            <p style={{ fontSize: '13px' }}>
              Geplante Termine setzen ein
              veröffentlichtes Angebot voraus.
              Öffentliche Buchungen werden
              erst später freigeschaltet.
            </p>


            {/* VORSCHAU BERECHNEN */}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                marginTop: '25px'
              }}
            >

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void calculatePreview()
                }
                style={button}
              >
                {busy
                  ? 'Bitte warten ...'
                  : '👁️ Terminvorschau berechnen'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={closeEditor}
                style={secondaryButton}
              >
                Abbrechen
              </button>

            </div>

          </fieldset>


          {/* TERMINVORSCHAU */}

          {previewReady && (

            <div
              style={{
                background: colors.cream,
                border: '1px solid #B6C0A1',
                borderRadius: '20px',
                padding: '20px',
                marginTop: '25px'
              }}
            >

              <h2>Terminvorschau</h2>

              <div
                style={{
                  ...grid,
                  marginBottom: '20px'
                }}
              >

                <div>

                  <strong
                    style={{
                      fontSize: '32px',
                      color: colors.olive
                    }}
                  >
                    {preview.length}
                  </strong>

                  <div>Vorgesehene Termine</div>

                </div>

                <div>

                  <strong
                    style={{
                      fontSize: '32px',
                      color: colors.olive
                    }}
                  >
                    {form.max_participants}
                  </strong>

                  <div>Plätze pro Termin</div>

                </div>

                <div>

                  <strong
                    style={{
                      fontSize: '25px',
                      color: colors.olive
                    }}
                  >
                    {formatPrice(
                      form.price_override === ''
                        ? selectedOffer?.price || 0
                        : Number(form.price_override)
                    )}
                  </strong>

                  <div>Preis pro Person</div>

                </div>

              </div>

              <div
                style={{
                  maxHeight: '550px',
                  overflowY: 'auto'
                }}
              >

                {preview
                  .slice(0, previewLimit)
                  .map((item, index) => (

                    <div
                      key={item.starts_at}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '15px',
                        padding: '15px 0',
                        borderBottom:
                          '1px solid #DDE2D0'
                      }}
                    >

                      <div
                        style={{
                          minWidth: '40px',
                          height: '40px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: colors.light,
                          borderRadius: '12px',
                          fontWeight: 700
                        }}
                      >
                        {index + 1}
                      </div>

                      <div style={{ flex: '1 1 180px' }}>

                        <strong>
                          {formatDate(item.starts_at)}
                        </strong>

                        <div style={{ fontSize: '14px' }}>

                          {formatTime(item.starts_at)}

                          {' – '}

                          {
                            new Intl.DateTimeFormat(
                              'en-CA',
                              { timeZone: timezone }
                            ).format(
                              new Date(item.starts_at)
                            )
                            !==
                            new Intl.DateTimeFormat(
                              'en-CA',
                              { timeZone: timezone }
                            ).format(
                              new Date(item.ends_at)
                            )
                              ? `${formatDate(item.ends_at)}, `
                              : ''
                          }

                          {formatTime(item.ends_at)}

                          {' Uhr'}

                        </div>

                      </div>

                    </div>

                  ))}

              </div>

              {previewLimit < preview.length && (

                <button
                  type="button"
                  onClick={() =>
                    setPreviewLimit(
                      previous => previous + 20
                    )
                  }
                  style={{
                    ...secondaryButton,
                    marginTop: '20px'
                  }}
                >
                  Weitere Termine anzeigen
                </button>

              )}

              <p style={{ fontSize: '13px' }}>
                Diese Termine sind noch nicht
                gespeichert. Änderungen am Formular
                erfordern eine neue Vorschau.
              </p>

              <button
                type="button"
                disabled={busy || !previewReady}
                onClick={() => void saveSeries()}
                style={{
                  ...button,
                  width: '100%',
                  marginTop: '15px',
                  opacity: busy ? 0.5 : 1
                }}
              >
                {busy
                  ? 'Bitte warten ...'
                  : `✓ Terminserie mit ${preview.length} Terminen erstellen`}
              </button>

            </div>

          )}

        </div>

      )}


      {/* STATISTIKEN */}

      <div
        style={{
          ...grid,
          marginBottom: '25px'
        }}
      >

        {[
          {
            label: 'Alle Terminserien',
            value: series.length,
            filter: 'all',
            icon: '📅'
          },
          {
            label: 'Aktive Terminserien',
            value: activeCount,
            filter: 'active',
            icon: '↻'
          },
          {
            label: 'Deaktivierte Terminserien',
            value: inactiveCount,
            filter: 'inactive',
            icon: '⏸'
          }
        ].map(item => (

          <button
            type="button"
            key={item.filter}
            onClick={() => {

              setStatusFilter(item.filter);
              setSearch('');
              setOfferFilter('all');

            }}
            style={{
              ...panel,
              marginBottom: 0,
              color: colors.green,
              fontFamily: 'inherit',
              cursor: 'pointer',
              textAlign: 'left',
              background:
                statusFilter === item.filter
                  ? colors.light
                  : 'rgba(255,255,255,0.75)'
            }}
          >

            <div style={{ fontSize: '25px' }}>
              {item.icon}
            </div>

            <div
              style={{
                fontSize: '32px',
                fontWeight: 700
              }}
            >
              {item.value}
            </div>

            <div>{item.label}</div>

          </button>

        ))}

      </div>


      {/* SUCHE UND FILTER */}

      <div style={panel}>

        <h2>Terminserien suchen und filtern</h2>

        <div style={grid}>

          <input
            type="search"
            aria-label="Terminserie suchen"
            placeholder="Terminserie suchen ..."
            value={search}
            onChange={event =>
              setSearch(event.target.value)
            }
            style={field}
          />

          <select
            aria-label="Angebot filtern"
            value={offerFilter}
            onChange={event =>
              setOfferFilter(event.target.value)
            }
            style={field}
          >

            <option value="all">
              Alle Angebote
            </option>

            {offers.map(offer => (

              <option
                key={offer.id}
                value={offer.id}
              >
                {offer.title}
              </option>

            ))}

          </select>

          <select
            aria-label="Status filtern"
            value={statusFilter}
            onChange={event =>
              setStatusFilter(event.target.value)
            }
            style={field}
          >

            <option value="all">
              Alle Status
            </option>

            <option value="active">
              Aktiv
            </option>

            <option value="inactive">
              Deaktiviert
            </option>

          </select>

        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            marginTop: '20px'
          }}
        >

          <button
            type="button"
            onClick={() => {

              setSearch('');
              setOfferFilter('all');
              setStatusFilter('all');

            }}
            style={secondaryButton}
          >
            Filter zurücksetzen
          </button>

          <button
            type="button"
            disabled={busy || editorOpen}
            onClick={() => void loadData()}
            style={secondaryButton}
          >
            ↻ Aktualisieren
          </button>

        </div>

      </div>


      {/* BESTEHENDE TERMINSerien */}

      <h2>
        Meine Terminserien ({filteredSeries.length})
      </h2>

      {filteredSeries.length === 0 && (

        <div
          style={{
            ...panel,
            textAlign: 'center',
            padding: '40px 20px'
          }}
        >

          <div style={{ fontSize: '45px' }}>
            📅
          </div>

          <h3>

            {series.length === 0
              ? 'Noch keine Terminserien vorhanden'
              : 'Keine passenden Terminserien gefunden'}

          </h3>

          <p>

            {series.length === 0
              ? 'Erstelle deine erste wiederkehrende Veranstaltung.'
              : 'Passe deine Filtereinstellungen an.'}

          </p>

          {series.length === 0 && (

            <button
              type="button"
              disabled={busy}
              onClick={() => newSeries(offerFilter === 'all' ? undefined : offerFilter)}
              style={button}
            >
              + Erste Terminserie erstellen
            </button>

          )}

        </div>

      )}

      {filteredSeries.map(item => {

        const offer = offers.find(
          offer => offer.id === item.offer_id
        );

        return (

          <article
            key={item.id}
            style={panel}
          >

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '15px'
              }}
            >

              <div
                style={{
                  background: colors.light,
                  width: '65px',
                  height: '65px',
                  borderRadius: '18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '35px'
                }}
              >
                ↻
              </div>

              <div style={{ flex: '1 1 200px' }}>

                <span
                  style={{
                    background:
                      item.active
                        ? colors.light
                        : '#E5E5E5',
                    color:
                      item.active
                        ? colors.olive
                        : '#666666',
                    borderRadius: '20px',
                    padding: '5px 12px',
                    fontSize: '12px'
                  }}
                >
                  {item.active
                    ? '✓ Aktiv'
                    : 'Deaktiviert'}
                </span>

                <h2
                  style={{
                    fontSize: '23px',
                    margin: '10px 0'
                  }}
                >
                  {item.title ||
                    offer?.title ||
                    'Terminserie'}
                </h2>

                <p style={{ margin: '5px 0' }}>
                  {offer?.title || 'Unbekanntes Angebot'}
                </p>

              </div>

            </div>

            <div
              style={{
                ...grid,
                marginTop: '20px',
                fontSize: '14px'
              }}
            >

              <div>

                <strong>Wiederholung</strong>

                <p>{describeRecurrence(item)}</p>

              </div>

              <div>

                <strong>Zeitraum</strong>

                <p>

                  {formatCalendarDate(item.start_date)}

                  {' – '}

                  {item.end_date
                    ? formatCalendarDate(item.end_date)
                    : 'Ohne Enddatum'}

                </p>

              </div>

              <div>

                <strong>Beginn und Dauer</strong>

                <p>

                  {item.start_time.slice(0, 5)}

                  {' Uhr · '}

                  {item.duration_minutes}

                  {' Minuten'}

                </p>

              </div>

              <div>

                <strong>Generiert bis</strong>

                <p>

                  {item.generated_until
                    ? formatCalendarDate(
                        item.generated_until
                      )
                    : 'Noch nicht generiert'}

                </p>

              </div>

              <div>

                <strong>Maximale Wiederholungen</strong>

                <p>

                  {item.max_occurrences ??
                    'Bis zum Enddatum'}

                </p>

              </div>

              <div>

                <strong>Generierungsstatus</strong>

                <p>

                  {item.session_status === 'scheduled'
                    ? 'Geplant'
                    : 'Entwurf'}

                </p>

              </div>

            </div>


            {/* AKTIONEN */}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                borderTop: '1px solid #DDE2D0',
                paddingTop: '20px',
                marginTop: '15px'
              }}
            >

              {item.active ? (

                <>

                  <button
                    type="button"
                    disabled={busy || editorOpen}
                    onClick={() =>
                      void generateMissing(item)
                    }
                    style={button}
                  >
                    ↻ Fehlende Termine generieren
                  </button>

                  <button
                    type="button"
                    disabled={busy || editorOpen}
                    onClick={() =>
                      void deactivateSeries(
                        item,
                        false
                      )
                    }
                    style={secondaryButton}
                  >
                    Serie deaktivieren
                  </button>

                  <button
                    type="button"
                    disabled={busy || editorOpen}
                    onClick={() =>
                      void deactivateSeries(
                        item,
                        true
                      )
                    }
                    style={dangerButton}
                  >
                    Serie deaktivieren & Termine absagen
                  </button>

                </>

              ) : (

                <button
                  type="button"
                  disabled={busy || editorOpen}
                  onClick={() =>
                    void reactivateSeries(item)
                  }
                  style={button}
                >
                  ✓ Serie reaktivieren
                </button>

              )}

              <Link
                href="/admin/termine"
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
                style={secondaryButton}
              >
                Einzeltermine verwalten
              </Link>

              <Link
                href={`/admin/angebote/${item.offer_id}`}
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
                style={secondaryButton}
              >
                Zum Angebot
              </Link>

            </div>

          </article>

        );

      })}


      {/* FOOTER */}

      <p
        style={{
          textAlign: 'center',
          fontSize: '13px',
          color: colors.olive,
          marginTop: '40px'
        }}
      >
        RUNA NATURA · Terminserien
      </p>

    </section>

  );

}
