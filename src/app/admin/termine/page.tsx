
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../../../lib/supabase/client';


// ============================================
// RUNA NATURA
// TERMINVERWALTUNG
// SCHRITT 30.7.4
// ============================================

type SessionStatus =
  | 'draft'
  | 'scheduled'
  | 'cancelled'
  | 'completed';

type Offer = {
  id: string;
  title: string;
  location: string | null;
  price: number;
  duration_minutes: number;
  min_participants: number;
  max_participants: number;
  booking_notice_hours: number;
  status: string;
};

type Session = {
  id: string;
  offer_id: string;
  recurrence_id: string | null;
  starts_at: string;
  ends_at: string;
  timezone: string;
  location: string | null;
  max_participants: number;
  price_override: number | null;
  booking_opens_at: string | null;
  booking_closes_at: string | null;
  status: SessionStatus;
  internal_notes: string | null;
  is_modified: boolean;
  original_starts_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
};

type SessionForm = {
  offer_id: string;
  starts_at: string;
  ends_at: string;
  location: string;
  max_participants: number;
  price_override: string;
  booking_opens_at: string;
  booking_closes_at: string;
  internal_notes: string;
  status: SessionStatus;
};

const timezone = 'Europe/Zurich';

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  light: '#E5E9D8',
  brown: '#98603C',
  white: '#FFFFFF',
  red: '#A13B30'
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
  color: colors.red,
  borderColor: colors.red
};

const grid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    'repeat(auto-fit,minmax(min(100%,230px),1fr))',
  gap: '18px'
};

const statusLabels: Record<SessionStatus, string> = {
  draft: 'Entwurf',
  scheduled: 'Geplant',
  cancelled: 'Abgesagt',
  completed: 'Abgeschlossen'
};

const statusColors: Record<
  SessionStatus,
  { background: string; color: string }
> = {
  draft: {
    background: '#F4E7CD',
    color: '#805D25'
  },
  scheduled: {
    background: '#E5E9D8',
    color: '#536B32'
  },
  cancelled: {
    background: '#FBE8E4',
    color: '#A13B30'
  },
  completed: {
    background: '#E2E8ED',
    color: '#425A70'
  }
};


// ============================================
// HILFSFUNKTIONEN
// ============================================

function emptyForm(): SessionForm {
  return {
    offer_id: '',
    starts_at: '',
    ends_at: '',
    location: '',
    max_participants: 1,
    price_override: '',
    booking_opens_at: '',
    booking_closes_at: '',
    internal_notes: '',
    status: 'draft'
  };
}

function toSwissInput(value: string | Date) {

  const parts = new Intl.DateTimeFormat(
    'en-GB',
    {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }
  ).formatToParts(new Date(value));

  const get = (type: string) =>
    parts.find(
      item => item.type === type
    )?.value || '';

  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;

}

function swissToUtc(value: string): string {

  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
      .test(value)
  ) {
    throw new Error(
      'Bitte ein gültiges Datum und eine Uhrzeit eingeben.'
    );
  }

  const base = Date.parse(`${value}:00Z`);

  if (!Number.isFinite(base)) {
    throw new Error('Ungültiges Datum.');
  }

  const candidates = [60, 120]
    .map(offset =>
      new Date(base - offset * 60000)
    )
    .filter(date =>
      toSwissInput(date) === value
    );

  if (candidates.length === 0) {
    throw new Error(
      'Diese Uhrzeit existiert wegen der Zeitumstellung nicht oder ist ungültig.'
    );
  }

  if (candidates.length > 1) {
    throw new Error(
      'Diese Uhrzeit ist wegen der Zeitumstellung doppeldeutig. Bitte eine andere Uhrzeit auswählen.'
    );
  }

  return candidates[0].toISOString();

}

function formatDate(value: string) {

  return new Intl.DateTimeFormat(
    'de-CH',
    {
      timeZone: timezone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }
  ).format(new Date(value));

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

function formatDateTime(value: string) {
  return `${formatDate(value)}, ${formatTime(value)} Uhr`;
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

function getError(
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


// ============================================
// HAUPTKOMPONENTE
// ============================================

export default function SessionsPage() {

  const [supabase] = useState(
    () => createClient()
  );

  const [offers, setOffers] =
    useState<Offer[]>([]);

  const [sessions, setSessions] =
    useState<Session[]>([]);

  const [form, setForm] =
    useState<SessionForm>(emptyForm);

  const [editingId, setEditingId] =
    useState<string | null>(null);

  const [editorOpen, setEditorOpen] =
    useState(false);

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

  const [search, setSearch] =
    useState('');

  const [statusFilter, setStatusFilter] =
    useState('all');

  const [offerFilter, setOfferFilter] =
    useState('all');

  const [periodFilter, setPeriodFilter] =
    useState('all');

  const [typeFilter, setTypeFilter] =
    useState('all');

  const [sortOrder, setSortOrder] =
    useState('ascending');

  const [visibleCount, setVisibleCount] =
    useState(30);

  const selectedOffer = offers.find(
    offer => offer.id === form.offer_id
  );

  const editingSession = sessions.find(
    session => session.id === editingId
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

      const allOffers: Offer[] = [];
      const allSessions: Session[] = [];

      const pageSize = 200;

      let offset = 0;

      while (true) {

        const result = await supabase
          .from('offers')
          .select(
            'id,title,location,price,duration_minutes,min_participants,max_participants,booking_notice_hours,status'
          )
          .order('title')
          .order('id')
          .range(
            offset,
            offset + pageSize - 1
          );

        if (result.error) {
          throw result.error;
        }

        const rows = result.data || [];

        allOffers.push(...rows);

        if (rows.length < pageSize) break;

        offset += pageSize;

      }

      offset = 0;

      while (true) {

        const result = await supabase
          .from('offer_sessions')
          .select('*')
          .order('starts_at')
          .order('id')
          .range(
            offset,
            offset + pageSize - 1
          );

        if (result.error) {
          throw result.error;
        }

        const rows = result.data || [];

        allSessions.push(...rows);

        if (rows.length < pageSize) break;

        offset += pageSize;

      }

      setOffers(allOffers);
      setSessions(allSessions);
      setReady(true);

      return true;

    } catch (error) {

      console.error(error);

      setMessage(
        getError(
          error,
          'Termine konnten nicht geladen werden.'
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


// ============================================
// UNGESPEICHERTE ÄNDERUNGEN
// ============================================

  useEffect(() => {

    function beforeUnload(
      event: BeforeUnloadEvent
    ) {

      if (!dirty && !busy) return;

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

  }, [dirty, busy]);

  useEffect(() => {

    setVisibleCount(30);

  }, [
    search,
    statusFilter,
    offerFilter,
    periodFilter,
    typeFilter,
    sortOrder
  ]);

  function canNavigate() {

    if (busy) return false;

    if (dirty) {

      return window.confirm(
        'Ungespeicherte Änderungen verwerfen?'
      );

    }

    return true;

  }


// ============================================
// FORMULAR AKTUALISIEREN
// ============================================

  function update<K extends keyof SessionForm>(
    key: K,
    value: SessionForm[K]
  ) {

    setForm(previous => ({
      ...previous,
      [key]: value
    }));

    setDirty(true);
    setMessage('');

  }

  function calculateTimes(
    start: string,
    offer: Offer
  ) {

    const startUtc = swissToUtc(start);

    const startMs = Date.parse(startUtc);

    const end = new Date(
      startMs +
      offer.duration_minutes * 60000
    );

    const bookingClose = new Date(
      startMs -
      offer.booking_notice_hours * 3600000
    );

    return {
      ends_at: toSwissInput(end),
      booking_closes_at:
        toSwissInput(bookingClose)
    };

  }

  function selectOffer(id: string) {

    const offer = offers.find(
      item => item.id === id
    );

    if (!offer) {

      update('offer_id', '');
      return;

    }

    let times = {
      ends_at: '',
      booking_closes_at: ''
    };

    if (form.starts_at) {

      try {

        times = calculateTimes(
          form.starts_at,
          offer
        );

      } catch {
        // Ungültige Uhrzeit wird beim
        // Speichern erneut geprüft.
      }

    }

    setForm(previous => ({
      ...previous,
      offer_id: offer.id,
      location: offer.location || '',
      max_participants:
        offer.max_participants,
      price_override: '',
      ...times
    }));

    setDirty(true);
    setMessage('');

  }

  function changeStart(value: string) {

    let times = {
      ends_at: '',
      booking_closes_at: ''
    };

    if (selectedOffer && value) {

      try {

        times = calculateTimes(
          value,
          selectedOffer
        );

      } catch {
        // Endzeit bleibt leer, bis eine
        // gültige Startzeit eingegeben wird.
      }

    }

    setForm(previous => ({
      ...previous,
      starts_at: value,
      ...times
    }));

    setDirty(true);
    setMessage('');

  }


// ============================================
// NEUER TERMIN
// ============================================

  function newSession() {

    if (busy || !canNavigate()) return;

    const offer = offers.find(
      item => item.status !== 'archived'
    );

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
      location: offer.location || '',
      max_participants:
        offer.max_participants
    });

    setEditingId(null);
    setEditorOpen(true);
    setDirty(false);
    setMessage('');

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });

  }


// ============================================
// TERMIN BEARBEITEN
// ============================================

  function editSession(session: Session) {

    if (busy || !canNavigate()) return;

    if (
      session.status === 'cancelled' ||
      session.status === 'completed'
    ) return;

    setForm({
      offer_id: session.offer_id,
      starts_at:
        toSwissInput(session.starts_at),
      ends_at:
        toSwissInput(session.ends_at),
      location: session.location || '',
      max_participants:
        session.max_participants,
      price_override:
        session.price_override === null
          ? ''
          : String(session.price_override),
      booking_opens_at:
        session.booking_opens_at
          ? toSwissInput(
              session.booking_opens_at
            )
          : '',
      booking_closes_at:
        session.booking_closes_at
          ? toSwissInput(
              session.booking_closes_at
            )
          : '',
      internal_notes:
        session.internal_notes || '',
      status: session.status
    });

    setEditingId(session.id);
    setEditorOpen(true);
    setDirty(false);
    setMessage('');

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });

  }

  function closeEditor() {

    if (!canNavigate()) return;

    setEditorOpen(false);
    setEditingId(null);
    setDirty(false);
    setForm(emptyForm());
    setMessage('');

  }


// ============================================
// TERMIN VALIDIEREN
// ============================================

  function validate(
    status: 'draft' | 'scheduled'
  ) {

    if (
      !selectedOffer ||
      selectedOffer.status === 'archived'
    ) {

      throw new Error(
        'Bitte ein gültiges, nicht archiviertes Angebot auswählen.'
      );

    }

    if (
      !form.starts_at ||
      !form.ends_at
    ) {

      throw new Error(
        'Bitte Startdatum und Enddatum eingeben.'
      );

    }

    const startsAt = swissToUtc(
      form.starts_at
    );

    const endsAt = swissToUtc(
      form.ends_at
    );

    const startMs = Date.parse(startsAt);
    const endMs = Date.parse(endsAt);

    if (endMs <= startMs) {

      throw new Error(
        'Das Ende muss nach dem Beginn liegen.'
      );

    }

    if (status === 'scheduled') {

      if (
        selectedOffer.status !== 'published'
      ) {

        throw new Error(
          'Bitte veröffentliche zuerst das Angebot.'
        );

      }

      if (startMs <= Date.now()) {

        throw new Error(
          'Geplante Termine müssen in der Zukunft liegen.'
        );

      }

    }

    if (
      !Number.isInteger(
        form.max_participants
      ) ||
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

    let price: number | null = null;

    if (form.price_override !== '') {

      price = Number(form.price_override);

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

    const bookingOpens =
      form.booking_opens_at
        ? swissToUtc(
            form.booking_opens_at
          )
        : null;

    const bookingCloses =
      form.booking_closes_at
        ? swissToUtc(
            form.booking_closes_at
          )
        : null;

    if (
      bookingCloses &&
      Date.parse(bookingCloses) > startMs
    ) {

      throw new Error(
        'Der Buchungsschluss darf nicht nach Veranstaltungsbeginn liegen.'
      );

    }

    if (
      bookingOpens &&
      Date.parse(bookingOpens) >= startMs
    ) {

      throw new Error(
        'Der Buchungsbeginn muss vor dem Veranstaltungsbeginn liegen.'
      );

    }

    if (
      bookingOpens &&
      bookingCloses &&
      Date.parse(bookingOpens) >=
        Date.parse(bookingCloses)
    ) {

      throw new Error(
        'Der Buchungsbeginn muss vor dem Buchungsschluss liegen.'
      );

    }

    return {
      offer_id: form.offer_id,
      starts_at: startsAt,
      ends_at: endsAt,
      timezone,
      location:
        form.location.trim() || null,
      max_participants:
        form.max_participants,
      price_override: price,
      booking_opens_at: bookingOpens,
      booking_closes_at: bookingCloses,
      internal_notes:
        form.internal_notes.trim() || null,
      status
    };

  }


// ============================================
// TERMIN SPEICHERN
// ============================================

  async function saveSession(
    status: 'draft' | 'scheduled'
  ) {

    if (
      busy ||
      !authorized ||
      !ready
    ) return;

    setMessage('');
    setMessageError(false);

    try {

      const payload = validate(status);

      if (
        editingSession?.recurrence_id &&
        !window.confirm(
          'Nur diesen Einzeltermin der Terminserie ändern? Die übrigen Serientermine bleiben unverändert.'
        )
      ) return;

      if (
        status === 'scheduled' &&
        !window.confirm(
          'Diesen Termin als geplant speichern?'
        )
      ) return;

      if (
        editingSession?.status ===
          'scheduled' &&
        status === 'draft' &&
        !window.confirm(
          'Diesen geplanten Termin zurück in den Entwurfsstatus setzen?'
        )
      ) return;

      setBusy(true);

      if (editingId) {

        const result = await supabase
          .from('offer_sessions')
          .update(payload)
          .eq('id', editingId)
          .in('status', [
            'draft',
            'scheduled'
          ])
          .select('id')
          .single();

        if (result.error) {
          throw result.error;
        }

      } else {

        const result = await supabase
          .from('offer_sessions')
          .insert(payload)
          .select('id')
          .single();

        if (result.error) {
          throw result.error;
        }

      }

      setDirty(false);
      setEditorOpen(false);
      setEditingId(null);
      setForm(emptyForm());

      const refreshed = await loadData();

      setMessage(
        refreshed
          ? 'Termin erfolgreich gespeichert.'
          : 'Termin gespeichert. Bitte lade die Übersicht neu.'
      );

      setMessageError(!refreshed);

    } catch (error) {

      console.error(error);

      setMessage(
        getError(
          error,
          'Der Termin konnte nicht gespeichert werden.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// TERMINSTATUS ÄNDERN
// ============================================

  async function changeStatus(
    session: Session,
    nextStatus: SessionStatus
  ) {

    if (
      busy ||
      editorOpen ||
      !authorized ||
      !ready
    ) return;

    const allowed =
      (
        ['draft', 'scheduled']
          .includes(session.status) &&
        nextStatus === 'cancelled'
      ) ||
      (
        session.status === 'scheduled' &&
        nextStatus === 'completed'
      ) ||
      (
        session.status === 'cancelled' &&
        nextStatus === 'draft'
      );

    if (!allowed) return;

    if (
      nextStatus === 'completed' &&
      Date.parse(session.ends_at) >
        Date.now()
    ) {

      setMessage(
        'Ein Termin kann erst nach seinem Ende abgeschlossen werden.'
      );

      setMessageError(true);

      return;

    }

    let cancellationReason:
      string | null = null;

    if (nextStatus === 'cancelled') {

      if (
        !window.confirm(
          'Möchtest du diesen Termin wirklich absagen? Es werden noch keine automatischen Kundenbenachrichtigungen versendet.'
        )
      ) return;

      const reason = window.prompt(
        'Optional: Grund für die Absage',
        ''
      );

      if (reason === null) return;

      cancellationReason =
        reason.trim().slice(0, 1000) ||
        null;

    } else {

      const text =
        nextStatus === 'completed'
          ? 'Diesen Termin als abgeschlossen markieren?'
          : 'Diesen abgesagten Termin als Entwurf wiederherstellen?';

      if (!window.confirm(text)) return;

    }

    setBusy(true);
    setMessage('');
    setMessageError(false);

    try {

      const result = await supabase
        .from('offer_sessions')
        .update({
          status: nextStatus,
          cancellation_reason:
            cancellationReason
        })
        .eq('id', session.id)
        .eq('status', session.status)
        .select('id')
        .single();

      if (result.error) {
        throw result.error;
      }

      const refreshed = await loadData();

      setMessage(
        `Terminstatus geändert: ${
          statusLabels[nextStatus]
        }.${
          refreshed
            ? ''
            : ' Bitte Übersicht neu laden.'
        }`
      );

      setMessageError(!refreshed);

    } catch (error) {

      console.error(error);

      setMessage(
        getError(
          error,
          'Der Terminstatus konnte nicht geändert werden.'
        )
      );

      setMessageError(true);

    } finally {

      setBusy(false);

    }

  }


// ============================================
// FILTER UND STATISTIKEN
// ============================================

  const now = Date.now();

  const upcomingCount = sessions.filter(
    session =>
      session.status === 'scheduled' &&
      Date.parse(session.starts_at) > now
  ).length;

  const draftCount = sessions.filter(
    session => session.status === 'draft'
  ).length;

  const completedCount = sessions.filter(
    session =>
      session.status === 'completed'
  ).length;

  const cancelledCount = sessions.filter(
    session =>
      session.status === 'cancelled'
  ).length;

  const seriesCount = sessions.filter(
    session =>
      session.recurrence_id !== null
  ).length;

  function resetFilters() {

    setSearch('');
    setStatusFilter('all');
    setOfferFilter('all');
    setPeriodFilter('all');
    setTypeFilter('all');

  }

  function applyStatistic(
    status: string,
    period = 'all',
    type = 'all'
  ) {

    resetFilters();

    setStatusFilter(status);
    setPeriodFilter(period);
    setTypeFilter(type);

  }

  const filteredSessions = sessions
    .filter(session => {

      const offer = offers.find(
        item => item.id === session.offer_id
      );

      const text = [
        offer?.title,
        session.location,
        offer?.location,
        formatDate(session.starts_at),
        toSwissInput(session.starts_at)
          .slice(0, 10),
        statusLabels[session.status]
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const start =
        Date.parse(session.starts_at);

      const end =
        Date.parse(session.ends_at);

      const matchesPeriod =
        periodFilter === 'all' ||
        (
          periodFilter === 'future' &&
          start > now
        ) ||
        (
          periodFilter === 'current' &&
          start <= now &&
          end > now
        ) ||
        (
          periodFilter === 'past' &&
          end <= now
        );

      const matchesType =
        typeFilter === 'all' ||
        (
          typeFilter === 'series' &&
          session.recurrence_id !== null
        ) ||
        (
          typeFilter === 'single' &&
          session.recurrence_id === null
        );

      return (
        text.includes(
          search.trim().toLowerCase()
        ) &&
        (
          statusFilter === 'all' ||
          session.status === statusFilter
        ) &&
        (
          offerFilter === 'all' ||
          session.offer_id === offerFilter
        ) &&
        matchesPeriod &&
        matchesType
      );

    })
    .sort((a, b) => {

      const difference =
        Date.parse(a.starts_at) -
        Date.parse(b.starts_at);

      return sortOrder === 'ascending'
        ? difference
        : -difference;

    });


// ============================================
// LADEANZEIGE UND ZUGRIFF
// ============================================

  if (loading) {

    return (
      <section style={panel}>
        <h2>
          Terminverwaltung wird geladen ...
        </h2>
      </section>
    );

  }

  if (!authorized || !ready) {

    return (

      <section style={panel}>

        <h1>
          {!authorized
            ? 'Zugriff verweigert'
            : 'Terminverwaltung nicht verfügbar'}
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
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
          marginBottom: '25px'
        }}
      >

        <div>

          <Link
            href="/admin/angebote"
            onClick={event => {
              if (!canNavigate()) {
                event.preventDefault();
              }
            }}
            style={{
              color: colors.olive,
              fontSize: '14px'
            }}
          >
            ← Zur Angebotsverwaltung
          </Link>

          <h1
            style={{
              fontSize:
                'clamp(26px,4vw,40px)',
              marginTop: '15px'
            }}
          >
            Terminverwaltung
          </h1>

          <p>
            Plane und verwalte deine Coachings,
            Workshops und Veranstaltungen.
          </p>

        </div>

        <button
          type="button"
          disabled={busy}
          onClick={newSession}
          style={button}
        >
          + Neuer Termin
        </button>

      </div>


      {/* ================================== */}
      {/* NAVIGATION EINZEL- UND SERIENTERMINE */}
      {/* ================================== */}

      <div
        style={{
          ...grid,
          marginBottom: '30px'
        }}
      >

        <div
          aria-current="page"
          style={{
            background: colors.olive,
            color: colors.white,
            border: '1px solid #536B32',
            borderRadius: '22px',
            padding: '25px',
            textAlign: 'center'
          }}
        >

          <div style={{ fontSize: '34px' }}>
            📅
          </div>

          <strong
            style={{ fontSize: '18px' }}
          >
            Einzeltermine
          </strong>

          <p
            style={{
              fontSize: '13px',
              marginBottom: 0
            }}
          >
            Termine erstellen und bearbeiten
          </p>

        </div>

        <Link
          href="/admin/termine/serien"
          onClick={event => {

            if (!canNavigate()) {
              event.preventDefault();
            }

          }}
          style={{
            display: 'block',
            background: colors.light,
            color: colors.green,
            border: '1px solid #B6C0A1',
            borderRadius: '22px',
            padding: '25px',
            textAlign: 'center',
            textDecoration: 'none'
          }}
        >

          <div style={{ fontSize: '34px' }}>
            ↻
          </div>

          <strong
            style={{ fontSize: '18px' }}
          >
            Wiederkehrende Termine
          </strong>

          <p
            style={{
              fontSize: '13px',
              marginBottom: 0
            }}
          >
            Terminserien erstellen und verwalten
          </p>

        </Link>

      </div>


      {/* STATUSMELDUNGEN */}

      {message && (

        <div
          role={
            messageError
              ? 'alert'
              : 'status'
          }
          style={{
            ...panel,
            background:
              messageError
                ? '#FBE8E4'
                : colors.light,
            color:
              messageError
                ? colors.red
                : colors.green
          }}
        >
          {message}
        </div>

      )}


      {/* ================================== */}
      {/* TERMINEDITOR */}
      {/* ================================== */}

      {editorOpen && (

        <div style={panel}>

          <h2>
            {editingId
              ? 'Termin bearbeiten'
              : 'Neuen Termin erstellen'}
          </h2>

          {editingSession?.recurrence_id && (

            <div
              style={{
                background: colors.light,
                borderRadius: '12px',
                padding: '15px',
                marginBottom: '20px'
              }}
            >
              ↻ Dieser Termin gehört zu einer
              Terminserie. Änderungen betreffen
              ausschliesslich diesen Einzeltermin.
            </div>

          )}

          <fieldset
            disabled={busy}
            style={{
              border: 'none',
              padding: 0,
              margin: 0,
              minWidth: 0
            }}
          >

            <h3>🌿 Angebot</h3>

            <label>

              <strong>Angebot auswählen *</strong>

              <select
                value={form.offer_id}
                disabled={editingId !== null}
                onChange={event =>
                  selectOffer(
                    event.target.value
                  )
                }
                style={field}
              >

                <option value="">
                  Bitte auswählen
                </option>

                {offers
                  .filter(
                    offer =>
                      offer.status !==
                        'archived' ||
                      offer.id ===
                        form.offer_id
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

                      {offer.status === 'archived'
                        ? ' (Archiviert)'
                        : ''}

                    </option>

                  ))}

              </select>

            </label>


            {/* DATUM UND UHRZEIT */}

            <h3
              style={{ marginTop: '30px' }}
            >
              📅 Datum und Uhrzeit
            </h3>

            <div style={grid}>

              <label>

                <strong>Beginn *</strong>

                <input
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={event =>
                    changeStart(
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

              <label>

                <strong>Ende *</strong>

                <input
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={event =>
                    update(
                      'ends_at',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

            </div>

            <p style={{ fontSize: '13px' }}>
              Die Endzeit wird anhand der
              Angebotsdauer vorgeschlagen.
              Du kannst sie individuell ändern.
              Zeitzone: Schweiz (Europe/Zurich).
            </p>


            {/* VERANSTALTUNGSORT */}

            <h3
              style={{ marginTop: '30px' }}
            >
              📍 Veranstaltungsort
            </h3>

            <input
              type="text"
              aria-label="Veranstaltungsort"
              maxLength={250}
              value={form.location}
              placeholder="Ort des Coachings oder Workshops"
              onChange={event =>
                update(
                  'location',
                  event.target.value
                )
              }
              style={field}
            />


            {/* PREISE UND TEILNEHMER */}

            <h3
              style={{ marginTop: '30px' }}
            >
              💰 Preise und Teilnehmer
            </h3>

            <div style={grid}>

              <label>

                <strong>
                  Maximale Teilnehmerzahl
                </strong>

                <input
                  type="number"
                  min={
                    selectedOffer
                      ?.min_participants || 1
                  }
                  max={
                    Math.min(
                      selectedOffer
                        ?.max_participants ||
                        10000,
                      10000
                    )
                  }
                  step={1}
                  value={
                    Number.isFinite(
                      form.max_participants
                    )
                      ? form.max_participants
                      : ''
                  }
                  onChange={event =>
                    update(
                      'max_participants',
                      event.target.valueAsNumber
                    )
                  }
                  style={field}
                />

              </label>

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
                      ? String(
                          selectedOffer.price
                        )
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
                  {formatPrice(
                    selectedOffer.price
                  )}
                </strong>

                {' '}pro Person.

                Ein leeres Preisfeld übernimmt
                den Standardpreis.
                CHF 0.00 bedeutet kostenlos.

              </p>

            )}


            {/* BUCHUNGSFRISTEN */}

            <h3
              style={{ marginTop: '30px' }}
            >
              📅 Buchungsfristen
            </h3>

            <div style={grid}>

              <label>

                <strong>Buchungsbeginn</strong>

                <input
                  type="datetime-local"
                  value={
                    form.booking_opens_at
                  }
                  onChange={event =>
                    update(
                      'booking_opens_at',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

              <label>

                <strong>Buchungsschluss</strong>

                <input
                  type="datetime-local"
                  value={
                    form.booking_closes_at
                  }
                  onChange={event =>
                    update(
                      'booking_closes_at',
                      event.target.value
                    )
                  }
                  style={field}
                />

              </label>

            </div>

            <p style={{ fontSize: '13px' }}>
              Der Buchungsschluss wird anhand
              der Angebotsvorgaben vorgeschlagen.
              Leere Felder bedeuten, dass keine
              zusätzliche Buchungsfrist für
              diesen Termin gespeichert wird.
            </p>


            {/* INTERNE NOTIZEN */}

            <h3
              style={{ marginTop: '30px' }}
            >
              🔒 Interne Notizen
            </h3>

            <textarea
              rows={5}
              aria-label="Interne Notizen"
              maxLength={10000}
              value={form.internal_notes}
              placeholder="Material, Vorbereitung und organisatorische Hinweise ..."
              onChange={event =>
                update(
                  'internal_notes',
                  event.target.value
                )
              }
              style={{
                ...field,
                resize: 'vertical'
              }}
            />

            <p style={{ fontSize: '13px' }}>
              Diese Notizen sind für die
              interne Verwaltung bestimmt.
            </p>


            {/* SPEICHERN */}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px',
                borderTop:
                  '1px solid #DDE2D0',
                paddingTop: '25px',
                marginTop: '25px'
              }}
            >

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void saveSession('draft')
                }
                style={secondaryButton}
              >
                Als Entwurf speichern
              </button>

              <button
                type="button"
                disabled={
                  busy ||
                  selectedOffer?.status !==
                    'published'
                }
                onClick={() =>
                  void saveSession(
                    'scheduled'
                  )
                }
                style={{
                  ...button,
                  opacity:
                    selectedOffer?.status ===
                      'published'
                      ? 1
                      : 0.5
                }}
              >
                {busy
                  ? 'Bitte warten ...'
                  : '✓ Termin planen'}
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

            {selectedOffer?.status !==
              'published' && (

              <p
                style={{
                  color: colors.brown,
                  fontSize: '13px'
                }}
              >
                Das Angebot muss veröffentlicht
                sein, bevor der Termin als
                geplant gespeichert werden kann.
              </p>

            )}

          </fieldset>

        </div>

      )}


      {/* ================================== */}
      {/* STATISTIKEN */}
      {/* ================================== */}

      <div
        style={{
          ...grid,
          marginBottom: '25px'
        }}
      >

        {[
          {
            icon: '📅',
            label: 'Alle Termine',
            value: sessions.length,
            status: 'all',
            period: 'all',
            type: 'all'
          },
          {
            icon: '🌿',
            label: 'Bevorstehend',
            value: upcomingCount,
            status: 'scheduled',
            period: 'future',
            type: 'all'
          },
          {
            icon: '📝',
            label: 'Entwürfe',
            value: draftCount,
            status: 'draft',
            period: 'all',
            type: 'all'
          },
          {
            icon: '↻',
            label: 'Serientermine',
            value: seriesCount,
            status: 'all',
            period: 'all',
            type: 'series'
          },
          {
            icon: '✓',
            label: 'Abgeschlossen',
            value: completedCount,
            status: 'completed',
            period: 'all',
            type: 'all'
          },
          {
            icon: '✕',
            label: 'Abgesagt',
            value: cancelledCount,
            status: 'cancelled',
            period: 'all',
            type: 'all'
          }
        ].map(item => {

          const active =
            statusFilter === item.status &&
            periodFilter === item.period &&
            typeFilter === item.type &&
            offerFilter === 'all' &&
            search === '';

          return (

            <button
              type="button"
              key={item.label}
              onClick={() =>
                applyStatistic(
                  item.status,
                  item.period,
                  item.type
                )
              }
              aria-pressed={active}
              style={{
                ...panel,
                marginBottom: 0,
                textAlign: 'left',
                color: colors.green,
                fontFamily: 'inherit',
                cursor: 'pointer',
                background:
                  active
                    ? colors.light
                    : 'rgba(255,255,255,0.75)'
              }}
            >

              <div
                style={{ fontSize: '25px' }}
              >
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

          );

        })}

      </div>


      {/* ================================== */}
      {/* SUCHE UND FILTER */}
      {/* ================================== */}

      <div style={panel}>

        <h2>Termine suchen und filtern</h2>

        <div style={grid}>

          <label>

            <strong>Suche</strong>

            <input
              type="search"
              value={search}
              placeholder="Angebot, Ort oder Datum ..."
              onChange={event =>
                setSearch(
                  event.target.value
                )
              }
              style={field}
            />

          </label>

          <label>

            <strong>Angebot</strong>

            <select
              value={offerFilter}
              onChange={event =>
                setOfferFilter(
                  event.target.value
                )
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

          </label>

          <label>

            <strong>Status</strong>

            <select
              value={statusFilter}
              onChange={event =>
                setStatusFilter(
                  event.target.value
                )
              }
              style={field}
            >

              <option value="all">
                Alle Status
              </option>

              <option value="draft">
                Entwurf
              </option>

              <option value="scheduled">
                Geplant
              </option>

              <option value="completed">
                Abgeschlossen
              </option>

              <option value="cancelled">
                Abgesagt
              </option>

            </select>

          </label>

          <label>

            <strong>Zeitraum</strong>

            <select
              value={periodFilter}
              onChange={event =>
                setPeriodFilter(
                  event.target.value
                )
              }
              style={field}
            >

              <option value="all">
                Alle Zeiträume
              </option>

              <option value="future">
                Bevorstehende Termine
              </option>

              <option value="current">
                Laufende Termine
              </option>

              <option value="past">
                Vergangene Termine
              </option>

            </select>

          </label>

          <label>

            <strong>Terminart</strong>

            <select
              value={typeFilter}
              onChange={event =>
                setTypeFilter(
                  event.target.value
                )
              }
              style={field}
            >

              <option value="all">
                Alle Terminarten
              </option>

              <option value="single">
                Nur Einzeltermine
              </option>

              <option value="series">
                Nur Serientermine
              </option>

            </select>

          </label>

          <label>

            <strong>Sortierung</strong>

            <select
              value={sortOrder}
              onChange={event =>
                setSortOrder(
                  event.target.value
                )
              }
              style={field}
            >

              <option value="ascending">
                Datum aufsteigend
              </option>

              <option value="descending">
                Datum absteigend
              </option>

            </select>

          </label>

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
            onClick={resetFilters}
            style={secondaryButton}
          >
            Filter zurücksetzen
          </button>

          <button
            type="button"
            disabled={busy || editorOpen}
            onClick={() => {

              setMessage('');
              void loadData();

            }}
            style={secondaryButton}
          >
            ↻ Aktualisieren
          </button>

        </div>

      </div>


      {/* ================================== */}
      {/* TERMINLISTE */}
      {/* ================================== */}

      <h2>
        Meine Termine ({filteredSessions.length})
      </h2>

      {filteredSessions.length === 0 && (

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

            {sessions.length === 0
              ? 'Noch keine Termine vorhanden'
              : 'Keine passenden Termine gefunden'}

          </h3>

          <p>

            {sessions.length === 0
              ? 'Erstelle einen Einzeltermin oder eine wiederkehrende Terminserie.'
              : 'Passe deine Filtereinstellungen an.'}

          </p>

          {sessions.length === 0 && (

            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >

              <button
                type="button"
                disabled={busy}
                onClick={newSession}
                style={button}
              >
                + Neuer Termin
              </button>

              <Link
                href="/admin/termine/serien"
                onClick={event => {

                  if (!canNavigate()) {
                    event.preventDefault();
                  }

                }}
                style={secondaryButton}
              >
                ↻ Neue Terminserie
              </Link>

            </div>

          )}

        </div>

      )}

      {filteredSessions
        .slice(0, visibleCount)
        .map(session => {

          const offer = offers.find(
            item =>
              item.id === session.offer_id
          );

          const status =
            statusColors[session.status];

          const day =
            new Intl.DateTimeFormat(
              'de-CH',
              {
                timeZone: timezone,
                day: '2-digit'
              }
            ).format(
              new Date(session.starts_at)
            );

          const month =
            new Intl.DateTimeFormat(
              'de-CH',
              {
                timeZone: timezone,
                month: 'short'
              }
            ).format(
              new Date(session.starts_at)
            );

          const year =
            new Intl.DateTimeFormat(
              'de-CH',
              {
                timeZone: timezone,
                year: 'numeric'
              }
            ).format(
              new Date(session.starts_at)
            );

          const sameDay =
            toSwissInput(session.starts_at)
              .slice(0, 10) ===
            toSwissInput(session.ends_at)
              .slice(0, 10);

          const price =
            session.price_override ??
            offer?.price;

          const canEdit =
            session.status === 'draft' ||
            session.status === 'scheduled';

          return (

            <article
              key={session.id}
              style={panel}
            >

              {/* DATUM UND TITEL */}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '18px'
                }}
              >

                <div
                  style={{
                    width: '85px',
                    minWidth: '85px',
                    padding: '12px 8px',
                    background: colors.light,
                    borderRadius: '18px',
                    textAlign: 'center',
                    color: colors.olive
                  }}
                >

                  <div
                    style={{
                      fontSize: '30px',
                      fontWeight: 700,
                      lineHeight: 1.2
                    }}
                  >
                    {day}
                  </div>

                  <div
                    style={{
                      fontSize: '13px',
                      textTransform: 'uppercase'
                    }}
                  >
                    {month}
                  </div>

                  <div
                    style={{
                      fontSize: '12px'
                    }}
                  >
                    {year}
                  </div>

                </div>

                <div
                  style={{
                    flex: '1 1 200px',
                    minWidth: 0
                  }}
                >

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}
                  >

                    <span
                      style={{
                        ...status,
                        padding: '5px 12px',
                        borderRadius: '20px',
                        fontSize: '12px'
                      }}
                    >
                      {statusLabels[
                        session.status
                      ]}
                    </span>

                    {session.recurrence_id && (

                      <span
                        style={{
                          background:
                            colors.light,
                          color:
                            colors.olive,
                          borderRadius: '20px',
                          padding: '5px 12px',
                          fontSize: '12px'
                        }}
                      >
                        ↻ Serientermin
                      </span>

                    )}

                    {session.recurrence_id &&
                      session.is_modified && (

                        <span
                          style={{
                            background:
                              '#F4E7CD',
                            color:
                              colors.brown,
                            borderRadius:
                              '20px',
                            padding:
                              '5px 12px',
                            fontSize: '12px'
                          }}
                        >
                          Individuell angepasst
                        </span>

                      )}

                  </div>

                  <h2
                    style={{
                      fontSize: '23px',
                      margin: '10px 0',
                      overflowWrap: 'anywhere'
                    }}
                  >
                    {offer?.title ||
                      'Unbekanntes Angebot'}
                  </h2>

                  <p
                    style={{
                      margin: '5px 0',
                      fontSize: '15px'
                    }}
                  >
                    {formatDate(
                      session.starts_at
                    )}
                  </p>

                  <strong>

                    {formatTime(
                      session.starts_at
                    )}

                    {' – '}

                    {!sameDay &&
                      `${formatDate(
                        session.ends_at
                      )}, `}

                    {formatTime(
                      session.ends_at
                    )}

                    {' Uhr'}

                  </strong>

                </div>

              </div>


              {/* TERMINDETAILS */}

              <div
                style={{
                  ...grid,
                  marginTop: '25px',
                  fontSize: '14px'
                }}
              >

                <div>

                  <strong>
                    📍 Veranstaltungsort
                  </strong>

                  <p>
                    {session.location ||
                      offer?.location ||
                      'Nicht festgelegt'}
                  </p>

                </div>

                <div>

                  <strong>
                    👥 Teilnehmer
                  </strong>

                  <p>
                    Maximal
                    {' '}
                    {session.max_participants}
                    {' '}Personen
                  </p>

                </div>

                <div>

                  <strong>
                    💰 Preis pro Person
                  </strong>

                  <p>

                    {price === undefined
                      ? 'Nicht verfügbar'
                      : formatPrice(price)}

                    {session.price_override !==
                      null && (

                        <small
                          style={{
                            display: 'block',
                            color: colors.brown
                          }}
                        >
                          Individueller Preis
                        </small>

                      )}

                  </p>

                </div>

                <div>

                  <strong>
                    Buchungsbeginn
                  </strong>

                  <p>

                    {session.booking_opens_at
                      ? formatDateTime(
                          session.booking_opens_at
                        )
                      : 'Nicht festgelegt'}

                  </p>

                </div>

                <div>

                  <strong>
                    Buchungsschluss
                  </strong>

                  <p>

                    {session.booking_closes_at
                      ? formatDateTime(
                          session.booking_closes_at
                        )
                      : 'Nicht festgelegt'}

                  </p>

                </div>

              </div>


              {/* ABSAGEINFORMATIONEN */}

              {session.status ===
                'cancelled' && (

                <div
                  style={{
                    background: '#FBE8E4',
                    color: colors.red,
                    borderRadius: '12px',
                    padding: '15px',
                    marginBottom: '15px',
                    fontSize: '13px'
                  }}
                >

                  <strong>
                    Termin abgesagt
                  </strong>

                  {session.cancelled_at && (

                    <div>
                      {formatDateTime(
                        session.cancelled_at
                      )}
                    </div>

                  )}

                  {session.cancellation_reason && (

                    <p
                      style={{
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                        marginBottom: 0
                      }}
                    >
                      Grund:
                      {' '}
                      {session.cancellation_reason}
                    </p>

                  )}

                </div>

              )}


              {/* URSPRÜNGLICHER SERIENTERMIN */}

              {session.recurrence_id &&
                session.original_starts_at &&
                Date.parse(
                  session.original_starts_at
                ) !==
                Date.parse(
                  session.starts_at
                ) && (

                  <p
                    style={{
                      fontSize: '13px',
                      color: colors.brown
                    }}
                  >

                    Ursprünglicher Termin:
                    {' '}

                    {formatDateTime(
                      session.original_starts_at
                    )}

                  </p>

                )}


              {/* INTERNE NOTIZEN */}

              {session.internal_notes && (

                <details
                  style={{
                    background: colors.cream,
                    borderRadius: '12px',
                    padding: '15px',
                    marginBottom: '15px'
                  }}
                >

                  <summary
                    style={{
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: '14px'
                    }}
                  >
                    🔒 Interne Notizen anzeigen
                  </summary>

                  <p
                    style={{
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                      fontSize: '14px'
                    }}
                  >
                    {session.internal_notes}
                  </p>

                </details>

              )}


              {/* ================================== */}
              {/* AKTIONEN */}
              {/* ================================== */}

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '12px',
                  borderTop:
                    '1px solid #DDE2D0',
                  paddingTop: '20px',
                  marginTop: '15px'
                }}
              >

                {canEdit && (

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      editSession(session)
                    }
                    style={button}
                  >
                    Bearbeiten
                  </button>

                )}

                {canEdit && (

                  <button
                    type="button"
                    disabled={
                      busy || editorOpen
                    }
                    onClick={() =>
                      void changeStatus(
                        session,
                        'cancelled'
                      )
                    }
                    style={dangerButton}
                  >
                    Termin absagen
                  </button>

                )}

                {session.status ===
                  'scheduled' &&
                  Date.parse(
                    session.ends_at
                  ) <= now && (

                    <button
                      type="button"
                      disabled={
                        busy || editorOpen
                      }
                      onClick={() =>
                        void changeStatus(
                          session,
                          'completed'
                        )
                      }
                      style={secondaryButton}
                    >
                      ✓ Abschliessen
                    </button>

                  )}

                {session.status ===
                  'cancelled' && (

                    <button
                      type="button"
                      disabled={
                        busy || editorOpen
                      }
                      onClick={() =>
                        void changeStatus(
                          session,
                          'draft'
                        )
                      }
                      style={button}
                    >
                      Als Entwurf wiederherstellen
                    </button>

                  )}

                {session.recurrence_id && (

                  <Link
                    href="/admin/termine/serien"
                    onClick={event => {

                      if (!canNavigate()) {
                        event.preventDefault();
                      }

                    }}
                    style={secondaryButton}
                  >
                    ↻ Terminserien verwalten
                  </Link>

                )}

                <Link
                  href={`/admin/angebote/${session.offer_id}`}
                  onClick={event => {

                    if (!canNavigate()) {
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


      {/* WEITERE TERMINE ANZEIGEN */}

      {visibleCount <
        filteredSessions.length && (

          <div
            style={{
              textAlign: 'center',
              margin: '25px 0'
            }}
          >

            <p style={{ fontSize: '13px' }}>

              {visibleCount}
              {' '}von{' '}
              {filteredSessions.length}
              {' '}Terminen angezeigt

            </p>

            <button
              type="button"
              onClick={() =>
                setVisibleCount(
                  previous => previous + 30
                )
              }
              style={secondaryButton}
            >
              Weitere Termine anzeigen
            </button>

          </div>

        )}


      {/* FOOTER */}

      <p
        style={{
          textAlign: 'center',
          fontSize: '13px',
          color: colors.olive,
          marginTop: '40px'
        }}
      >
        RUNA NATURA · Terminverwaltung
      </p>

    </section>

  );

}
