
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../../../lib/supabase/client';


// ============================================
// RUNA NATURA
// EINZELTERMINVERWALTUNG
// MIT ANGEBOTSVERKNÜPFUNG
// ============================================

type Status =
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
  status: Status;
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
  status: Status;
};


// ============================================
// DESIGN
// ============================================

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  light: '#E5E9D8',
  brown: '#98603C',
  red: '#A13B30',
  white: '#FFFFFF'
};

const panel: CSSProperties = {
  background: 'rgba(255,255,255,0.75)',
  border: '1px solid #B6C0A1',
  borderRadius: 22,
  padding: 22,
  marginBottom: 22,
  minWidth: 0
};

const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '12px 15px',
  border: '1px solid #B6C0A1',
  borderRadius: 12,
  background: '#FFFFFF',
  color: '#293C20',
  fontFamily: 'inherit',
  fontSize: 14
};

const button: CSSProperties = {
  display: 'inline-block',
  background: colors.olive,
  color: colors.white,
  border: '1px solid transparent',
  borderRadius: 25,
  padding: '12px 22px',
  fontFamily: 'inherit',
  fontSize: 14,
  cursor: 'pointer',
  textDecoration: 'none',
  textAlign: 'center'
};

const secondaryButton: CSSProperties = {
  ...button,
  background: 'transparent',
  border: '1px solid #536B32',
  color: colors.olive
};

const dangerButton: CSSProperties = {
  ...button,
  background: colors.red
};

const grid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
  gap: 18
};

const actions: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12
};

const statusLabels: Record<Status, string> = {
  draft: 'Entwurf',
  scheduled: 'Geplant',
  cancelled: 'Abgesagt',
  completed: 'Abgeschlossen'
};

const statusColors: Record<Status, string> = {
  draft: '#F4E7CD',
  scheduled: '#E5E9D8',
  cancelled: '#FBE8E4',
  completed: '#E1E7ED'
};

const initialForm: SessionForm = {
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


// ============================================
// SCHWEIZER ZEITZONE
// ============================================

function toSwissInput(value: string | Date) {

  const date = new Date(value);

  const parts = new Intl.DateTimeFormat(
    'en-GB',
    {
      timeZone: 'Europe/Zurich',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }
  ).formatToParts(date);

  const get = (type: string) =>
    parts.find(p => p.type === type)?.value || '';

  return (
    `${get('year')}-${get('month')}-${get('day')}` +
    `T${get('hour')}:${get('minute')}`
  );

}


function swissToUtc(value: string): string {

  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
      .test(value)
  ) {

    throw new Error(
      'Bitte ein gültiges Datum mit Uhrzeit eingeben.'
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
      'Diese Uhrzeit existiert wegen der Zeitumstellung nicht.'
    );

  }

  if (candidates.length > 1) {

    throw new Error(
      'Diese Uhrzeit ist wegen der Zeitumstellung mehrdeutig. Bitte eine andere Uhrzeit wählen.'
    );

  }

  return candidates[0].toISOString();

}


function formatDate(value: string) {

  return new Intl.DateTimeFormat(
    'de-CH',
    {
      timeZone: 'Europe/Zurich',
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
      timeZone: 'Europe/Zurich',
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

  if (Number(value) === 0) {

    return 'Kostenlos';

  }

  return new Intl.NumberFormat(
    'de-CH',
    {
      style: 'currency',
      currency: 'CHF'
    }
  ).format(Number(value));

}


// ============================================
// HAUPTKOMPONENTE
// ============================================

export default function TerminePage() {

  const [supabase] = useState(
    () => createClient()
  );

  const [offers, setOffers] =
    useState<Offer[]>([]);

  const [sessions, setSessions] =
    useState<Session[]>([]);

  const [form, setForm] =
    useState<SessionForm>({ ...initialForm });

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

  const [offerFilter, setOfferFilter] =
    useState('all');

  const [statusFilter, setStatusFilter] =
    useState('all');

  const [periodFilter, setPeriodFilter] =
    useState('all');

  const [typeFilter, setTypeFilter] =
    useState('all');

  const [sortOrder, setSortOrder] =
    useState('ascending');

  const [visibleCount, setVisibleCount] =
    useState(30);

  const [contextApplied, setContextApplied] =
    useState(false);

  const [returnOffer, setReturnOffer] =
    useState('');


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
          'Zugriff verweigert.'
        );

      }

      setAuthorized(true);

      const allOffers: Offer[] = [];

      for (
        let offset = 0;
        ;
        offset += 200
      ) {

        const result = await supabase

          .from('offers')

          .select(
            'id,title,location,price,duration_minutes,min_participants,max_participants,booking_notice_hours,status'
          )

          .order('title')
          .order('id')

          .range(offset, offset + 199);

        if (result.error) {

          throw result.error;

        }

        const items = result.data || [];

        allOffers.push(...items);

        if (items.length < 200) break;

      }

      const allSessions: Session[] = [];

      for (
        let offset = 0;
        ;
        offset += 200
      ) {

        const result = await supabase

          .from('offer_sessions')

          .select('*')

          .order('starts_at')
          .order('id')

          .range(offset, offset + 199);

        if (result.error) {

          throw result.error;

        }

        const items = result.data || [];

        allSessions.push(...items);

        if (items.length < 200) break;

      }

      setOffers(allOffers);
      setSessions(allSessions);
      setReady(true);

      return true;

    } catch (error) {

      console.error(error);

      setMessageError(true);

      setMessage(
        error instanceof Error
          ? error.message
          : 'Termine konnten nicht geladen werden.'
      );

      return false;

    } finally {

      setLoading(false);

    }

  }


  useEffect(() => {

    void loadData();

  }, []);


// ============================================
// AUTOMATISCHE ANGEBOTSAUSWAHL
// ============================================

  useEffect(() => {

    if (
      !ready ||
      loading ||
      contextApplied
    ) return;

    setContextApplied(true);

    const query = new URLSearchParams(
      window.location.search
    );

    const requestedOffer =
      query.get('offer');

    if (!requestedOffer) return;

    const offer = offers.find(
      item => item.id === requestedOffer
    );

    if (!offer) {

      setMessageError(true);

      setMessage(
        'Das ausgewählte Angebot wurde nicht gefunden.'
      );

      return;

    }

    setReturnOffer(offer.id);
    setOfferFilter(offer.id);

    const editId = query.get('edit');

    if (editId) {

      const session = sessions.find(
        item =>
          item.id === editId &&
          item.offer_id === offer.id
      );

      if (session) {

        editSession(session);

      } else {

        setMessageError(true);

        setMessage(
          'Der ausgewählte Termin wurde nicht gefunden.'
        );

      }

    } else if (
      query.get('new') === '1'
    ) {

      if (offer.status !== 'archived') {

        newSession(offer.id);

      }

    }

  }, [
    ready,
    loading,
    contextApplied,
    offers,
    sessions
  ]);


// ============================================
// DIREKT ZU EINEM TERMIN SPRINGEN
// ============================================

  useEffect(() => {

    if (
      !ready ||
      loading ||
      !contextApplied
    ) return;

    const hash = window.location.hash;

    if (!hash.startsWith('#termin-')) return;

    const sessionId = hash.slice(8);

    const index = filteredSessions()
      .findIndex(item => item.id === sessionId);

    if (index < 0) return;

    if (index >= visibleCount) {

      setVisibleCount(index + 1);

      return;

    }

    document
      .getElementById(`termin-${sessionId}`)
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });

  }, [
    ready,
    loading,
    contextApplied,
    offerFilter,
    visibleCount,
    sessions
  ]);


// ============================================
// UNGESPEICHERTE ÄNDERUNGEN
// ============================================

  useEffect(() => {

    function handleBeforeUnload(
      event: BeforeUnloadEvent
    ) {

      if (!dirty && !busy) return;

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

  }, [dirty, busy]);


  function canLeave(): boolean {

    if (busy) return false;

    if (!dirty) return true;

    return window.confirm(
      'Ungespeicherte Änderungen verwerfen?'
    );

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


// ============================================
// ANGEBOT AUSWÄHLEN
// ============================================

  function selectOffer(offerId: string) {

    const offer = offers.find(
      item => item.id === offerId
    );

    if (
      !offer ||
      offer.status === 'archived'
    ) return;

    let endsAt = form.ends_at;

    let bookingCloses =
      form.booking_closes_at;

    if (form.starts_at) {

      try {

        const start = Date.parse(
          swissToUtc(form.starts_at)
        );

        endsAt = toSwissInput(
          new Date(
            start +
            offer.duration_minutes * 60000
          )
        );

        bookingCloses = toSwissInput(
          new Date(
            start -
            offer.booking_notice_hours *
            3600000
          )
        );

      } catch {

        endsAt = '';
        bookingCloses = '';

      }

    }

    setForm(previous => ({
      ...previous,
      offer_id: offer.id,
      location: offer.location || '',
      max_participants:
        offer.max_participants,
      price_override: '',
      ends_at: endsAt,
      booking_closes_at: bookingCloses
    }));

    setDirty(true);
    setMessage('');

  }


// ============================================
// BEGINN ÄNDERN
// ============================================

  function changeStart(value: string) {

    const offer = offers.find(
      item => item.id === form.offer_id
    );

    let endsAt = '';

    let bookingCloses = '';

    if (value && offer) {

      try {

        const start = Date.parse(
          swissToUtc(value)
        );

        endsAt = toSwissInput(
          new Date(
            start +
            offer.duration_minutes * 60000
          )
        );

        bookingCloses = toSwissInput(
          new Date(
            start -
            offer.booking_notice_hours *
            3600000
          )
        );

      } catch {

        // Die Eingabe wird beim Speichern geprüft.

      }

    }

    setForm(previous => ({
      ...previous,
      starts_at: value,
      ends_at: endsAt,
      booking_closes_at: bookingCloses
    }));

    setDirty(true);
    setMessage('');

  }


// ============================================
// NEUEN TERMIN ERSTELLEN
// ============================================

  function newSession(preferredId?: string) {

    if (!canLeave()) return;

    const offer = preferredId

      ? offers.find(
          item =>
            item.id === preferredId &&
            item.status !== 'archived'
        )

      : offers.find(
          item =>
            item.status !== 'archived'
        );

    if (!offer) {

      setMessageError(true);

      setMessage(
        'Bitte zuerst ein verfügbares Angebot erstellen oder auswählen.'
      );

      return;

    }

    setEditingId(null);

    setForm({
      ...initialForm,
      offer_id: offer.id,
      location: offer.location || '',
      max_participants:
        offer.max_participants
    });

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

    if (!canLeave()) return;

    if (
      session.status === 'cancelled' ||
      session.status === 'completed'
    ) {

      setMessageError(true);

      setMessage(
        'Dieser Termin kann momentan nicht bearbeitet werden.'
      );

      return;

    }

    const offer = offers.find(
      item => item.id === session.offer_id
    );

    if (
      !offer ||
      offer.status === 'archived'
    ) {

      setMessageError(true);

      setMessage(
        'Bitte stelle das Angebot zuerst wieder her.'
      );

      return;

    }

    setEditingId(session.id);

    setForm({
      offer_id: session.offer_id,

      starts_at:
        toSwissInput(session.starts_at),

      ends_at:
        toSwissInput(session.ends_at),

      location:
        session.location || '',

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

    setEditorOpen(true);
    setDirty(false);
    setMessage('');

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });

  }


// ============================================
// EDITOR SCHLIESSEN
// ============================================

  function closeEditor() {

    if (!canLeave()) return;

    setEditorOpen(false);
    setEditingId(null);
    setDirty(false);

    setForm({ ...initialForm });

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

    try {

      const offer = offers.find(
        item => item.id === form.offer_id
      );

      if (
        !offer ||
        offer.status === 'archived'
      ) {

        throw new Error(
          'Bitte ein gültiges Angebot auswählen.'
        );

      }

      if (
        status === 'scheduled' &&
        offer.status !== 'published'
      ) {

        throw new Error(
          'Das Angebot muss zuerst veröffentlicht werden.'
        );

      }

      if (
        !form.starts_at ||
        !form.ends_at
      ) {

        throw new Error(
          'Bitte Beginn und Ende des Termins eingeben.'
        );

      }

      const startsAt =
        swissToUtc(form.starts_at);

      const endsAt =
        swissToUtc(form.ends_at);

      if (
        Date.parse(endsAt) <=
        Date.parse(startsAt)
      ) {

        throw new Error(
          'Das Ende muss nach dem Beginn liegen.'
        );

      }

      if (
        status === 'scheduled' &&
        Date.parse(startsAt) <= Date.now()
      ) {

        throw new Error(
          'Ein geplanter Termin muss in der Zukunft liegen.'
        );

      }

      if (
        !Number.isInteger(
          form.max_participants
        ) ||

        form.max_participants <
          offer.min_participants ||

        form.max_participants >
          offer.max_participants
      ) {

        throw new Error(
          `Die Teilnehmerzahl muss zwischen ${offer.min_participants} und ${offer.max_participants} liegen.`
        );

      }

      const priceOverride =
        form.price_override.trim() === ''
          ? null
          : Number(form.price_override);

      if (
        priceOverride !== null &&
        (
          !Number.isFinite(priceOverride) ||
          priceOverride < 0 ||
          priceOverride > 99999999.99 ||
          Math.abs(
            priceOverride * 100 -
            Math.round(priceOverride * 100)
          ) > 0.000001
        )
      ) {

        throw new Error(
          'Bitte einen gültigen Preis mit maximal zwei Dezimalstellen eingeben.'
        );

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

      const effectiveBookingCloses =
        bookingCloses

          ? Date.parse(bookingCloses)

          : Date.parse(startsAt) -
            offer.booking_notice_hours *
            3600000;

      if (
        effectiveBookingCloses >
        Date.parse(startsAt)
      ) {

        throw new Error(
          'Der Buchungsschluss darf nicht nach dem Veranstaltungsbeginn liegen.'
        );

      }

      if (
        bookingOpens &&
        (
          Date.parse(bookingOpens) >=
            Date.parse(startsAt) ||

          Date.parse(bookingOpens) >=
            effectiveBookingCloses
        )
      ) {

        throw new Error(
          'Der Buchungsbeginn muss vor dem Buchungsschluss und Veranstaltungsbeginn liegen.'
        );

      }

      const existing = sessions.find(
        item => item.id === editingId
      );

      if (
        existing?.recurrence_id &&
        !window.confirm(
          'Nur dieser einzelne Serientermin wird angepasst. Die übrige Terminserie bleibt unverändert. Fortfahren?'
        )
      ) {

        return;

      }

      if (
        status === 'scheduled' &&
        !window.confirm(
          'Möchtest du diesen Termin planen? Bei einem veröffentlichten Angebot wird er öffentlich angezeigt.'
        )
      ) {

        return;

      }

      if (
        status === 'draft' &&
        existing?.status === 'scheduled' &&
        !window.confirm(
          'Der Termin wird in einen Entwurf zurückgesetzt und nicht mehr öffentlich angezeigt. Fortfahren?'
        )
      ) {

        return;

      }

      setBusy(true);

      const payload = {
        offer_id: form.offer_id,
        starts_at: startsAt,
        ends_at: endsAt,
        timezone: 'Europe/Zurich',

        location:
          form.location.trim() || null,

        max_participants:
          form.max_participants,

        price_override:
          priceOverride,

        booking_opens_at:
          bookingOpens,

        booking_closes_at:
          bookingCloses,

        internal_notes:
          form.internal_notes.trim() || null,

        status
      };

      const result = editingId

        ? await supabase

            .from('offer_sessions')

            .update(payload)

            .eq('id', editingId)

            .in('status', [
              'draft',
              'scheduled'
            ])

            .select('id')
            .single()

        : await supabase

            .from('offer_sessions')

            .insert(payload)

            .select('id')
            .single();

      if (result.error) {

        throw result.error;

      }

      if (!result.data?.id) {

        throw new Error(
          'Der Termin konnte nicht gespeichert werden.'
        );

      }

      setDirty(false);
      setEditorOpen(false);
      setEditingId(null);

      setForm({ ...initialForm });

      const refreshed = await loadData();

      if (refreshed) {

        setMessageError(false);

        setMessage(
          status === 'scheduled'
            ? 'Der Termin wurde erfolgreich geplant.'
            : 'Der Terminentwurf wurde gespeichert.'
        );

      } else {

        setMessageError(true);

        setMessage(
          'Der Termin wurde gespeichert, aber die Liste konnte nicht aktualisiert werden.'
        );

      }

    } catch (error) {

      console.error(error);

      setMessageError(true);

      setMessage(
        error instanceof Error

          ? error.message

          : 'Der Termin konnte nicht gespeichert werden.'
      );

    } finally {

      setBusy(false);

    }

  }


// ============================================
// TERMINSTATUS ÄNDERN
// ============================================

  async function changeStatus(
    session: Session,
    status: Status
  ) {

    if (
      busy ||
      !ready ||
      !authorized
    ) return;

    if (
      editorOpen &&
      dirty
    ) {

      setMessageError(true);

      setMessage(
        'Bitte speichere oder schliesse zuerst den geöffneten Termineditor.'
      );

      return;

    }

    const offer = offers.find(
      item => item.id === session.offer_id
    );

    let reason: string | null = null;

    if (status === 'cancelled') {

      if (
        !['draft', 'scheduled']
          .includes(session.status)
      ) return;

      if (
        !window.confirm(
          'Möchtest du diesen Termin wirklich absagen? Er wird öffentlich ausgeblendet. Automatische Kundenbenachrichtigungen sind noch nicht eingerichtet.'
        )
      ) return;

      const input = window.prompt(
        'Optionaler interner Absagegrund:',
        ''
      );

      if (input === null) return;

      reason = input.trim() || null;

    } else if (status === 'completed') {

      if (
        session.status !== 'scheduled' ||
        Date.parse(session.ends_at) >
          Date.now()
      ) {

        setMessageError(true);

        setMessage(
          'Nur bereits beendete geplante Termine können abgeschlossen werden.'
        );

        return;

      }

      if (
        !window.confirm(
          'Diesen Termin als abgeschlossen markieren?'
        )
      ) return;

    } else if (status === 'draft') {

      if (
        session.status !== 'cancelled'
      ) return;

      if (
        !offer ||
        offer.status === 'archived'
      ) {

        setMessageError(true);

        setMessage(
          'Bitte stelle zuerst das zugehörige Angebot wieder her.'
        );

        return;

      }

      if (
        !window.confirm(
          'Diesen Termin als Entwurf wiederherstellen?'
        )
      ) return;

    } else {

      return;

    }

    setBusy(true);
    setMessage('');

    try {

      const payload: {
        status: Status;
        cancellation_reason?: string | null;
      } = { status };

      if (status === 'cancelled') {

        payload.cancellation_reason =
          reason;

      }

      if (status === 'draft') {

        payload.cancellation_reason =
          null;

      }

      const result = await supabase

        .from('offer_sessions')

        .update(payload)

        .eq('id', session.id)

        .eq('status', session.status)

        .select('id')
        .single();

      if (result.error) {

        throw result.error;

      }

      if (!result.data?.id) {

        throw new Error(
          'Der Terminstatus konnte nicht geändert werden.'
        );

      }

      if (editingId === session.id) {

        setEditorOpen(false);
        setEditingId(null);
        setDirty(false);

      }

      const refreshed = await loadData();

      if (refreshed) {

        setMessageError(false);

        setMessage(
          `Terminstatus: ${statusLabels[status]}.`
        );

      } else {

        setMessageError(true);

        setMessage(
          'Der Status wurde gespeichert. Die Liste konnte jedoch nicht aktualisiert werden.'
        );

      }

    } catch (error) {

      console.error(error);

      setMessageError(true);

      setMessage(
        'Der Terminstatus konnte nicht geändert werden.'
      );

    } finally {

      setBusy(false);

    }

  }


// ============================================
// FILTER UND SUCHE
// ============================================

  function filteredSessions() {

    const query =
      search.trim().toLowerCase();

    const now = Date.now();

    return sessions

      .filter(session => {

        const offer = offers.find(
          item => item.id === session.offer_id
        );

        if (
          offerFilter !== 'all' &&
          session.offer_id !== offerFilter
        ) return false;

        if (
          statusFilter !== 'all' &&
          session.status !== statusFilter
        ) return false;

        if (
          typeFilter === 'single' &&
          session.recurrence_id
        ) return false;

        if (
          typeFilter === 'series' &&
          !session.recurrence_id
        ) return false;

        if (
          periodFilter === 'future' &&
          Date.parse(session.starts_at) <= now
        ) return false;

        if (
          periodFilter === 'past' &&
          Date.parse(session.ends_at) > now
        ) return false;

        if (
          periodFilter === 'current' &&
          (
            Date.parse(session.starts_at) > now ||
            Date.parse(session.ends_at) <= now
          )
        ) return false;

        const searchable = [
          offer?.title,
          session.location,
          offer?.location,
          formatDate(session.starts_at),
          session.starts_at,
          statusLabels[session.status]
        ]

          .filter(Boolean)

          .join(' ')

          .toLowerCase();

        return searchable.includes(query);

      })

      .sort((a, b) => {

        const difference =
          Date.parse(a.starts_at) -
          Date.parse(b.starts_at);

        return sortOrder === 'ascending'

          ? difference

          : -difference;

      });

  }


  function resetFilters() {

    setSearch('');
    setOfferFilter(returnOffer || 'all');
    setStatusFilter('all');
    setPeriodFilter('all');
    setTypeFilter('all');
    setSortOrder('ascending');
    setVisibleCount(30);

  }


  function applyStatistic(
    status: string,
    period = 'all',
    type = 'all'
  ) {

    setSearch('');
    setStatusFilter(status);
    setPeriodFilter(period);
    setTypeFilter(type);
    setVisibleCount(30);

  }


// ============================================
// FORMULARFELDER
// ============================================

  function dateField(
    label: string,
    key:
      | 'starts_at'
      | 'ends_at'
      | 'booking_opens_at'
      | 'booking_closes_at'
  ) {

    return (

      <label style={{ display: 'block' }}>

        <strong>{label}</strong>

        <input

          type="datetime-local"

          value={form[key]}

          onChange={event => {

            if (key === 'starts_at') {

              changeStart(
                event.target.value
              );

            } else {

              update(
                key,
                event.target.value
              );

            }

          }}

          style={{
            ...field,
            marginTop: 8
          }}

        />

      </label>

    );

  }


// ============================================
// LADEANZEIGE
// ============================================

  if (loading && !ready) {

    return (

      <section style={panel}>

        <h2>Termine werden geladen ...</h2>

      </section>

    );

  }


// ============================================
// ZUGRIFFSKONTROLLE
// ============================================

  if (!authorized || !ready) {

    return (

      <section style={panel}>

        <h1>

          {!authorized

            ? 'Zugriff verweigert'

            : 'Terminverwaltung nicht verfügbar'}

        </h1>

        <p>{message}</p>

        <div style={actions}>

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

          {authorized && (

            <button

              type="button"

              style={secondaryButton}

              onClick={() => void loadData()}

            >

              Erneut versuchen

            </button>

          )}

        </div>

      </section>

    );

  }


// ============================================
// BERECHNETE DATEN
// ============================================

  const selectedOffer = offers.find(
    item => item.id === form.offer_id
  );

  const linkedOffer = offers.find(
    item => item.id === returnOffer
  );

  const editingSession = sessions.find(
    item => item.id === editingId
  );

  const filtered = filteredSessions();

  const scopedSessions = sessions.filter(
    item =>
      offerFilter === 'all' ||
      item.offer_id === offerFilter
  );

  const now = Date.now();

  const upcoming = scopedSessions.filter(
    item =>
      item.status === 'scheduled' &&
      Date.parse(item.starts_at) > now
  ).length;

  const drafts = scopedSessions.filter(
    item => item.status === 'draft'
  ).length;

  const cancelled = scopedSessions.filter(
    item => item.status === 'cancelled'
  ).length;

  const completed = scopedSessions.filter(
    item => item.status === 'completed'
  ).length;

  const seriesCount = scopedSessions.filter(
    item => item.recurrence_id
  ).length;

  const seriesOffer =
    offerFilter !== 'all'
      ? offerFilter
      : returnOffer;

  const seriesHref = seriesOffer

    ? `/admin/termine/serien?offer=${encodeURIComponent(seriesOffer)}`

    : '/admin/termine/serien';

  const backHref = returnOffer

    ? `/admin/angebote/${returnOffer}`

    : '/admin/angebote';

  const statistics = [

    {
      label: 'Alle Termine',
      count: scopedSessions.length,
      status: 'all',
      period: 'all',
      type: 'all'
    },

    {
      label: 'Bevorstehend',
      count: upcoming,
      status: 'scheduled',
      period: 'future',
      type: 'all'
    },

    {
      label: 'Entwürfe',
      count: drafts,
      status: 'draft',
      period: 'all',
      type: 'all'
    },

    {
      label: 'Abgesagt',
      count: cancelled,
      status: 'cancelled',
      period: 'all',
      type: 'all'
    },

    {
      label: 'Abgeschlossen',
      count: completed,
      status: 'completed',
      period: 'all',
      type: 'all'
    },

    {
      label: 'Serientermine',
      count: seriesCount,
      status: 'all',
      period: 'all',
      type: 'series'
    }

  ];


// ============================================
// HAUPTANSICHT
// ============================================

  return (

    <section

      style={{
        maxWidth: 1250,
        margin: '25px auto',
        color: colors.green
      }}

    >


      {/* KOPFBEREICH */}

      <div style={{ marginBottom: 25 }}>

        <Link

          href={backHref}

          onClick={event => {

            if (!canLeave()) {

              event.preventDefault();

            }

          }}

          style={{
            color: colors.olive,
            fontSize: 14
          }}

        >

          {returnOffer

            ? '← Zurück zum Angebot'

            : '← Zur Angebotsverwaltung'}

        </Link>

        <h1>Terminverwaltung</h1>

        <p>

          Plane und verwalte deine Coachings,
          Workshops und Veranstaltungen.

        </p>

        {linkedOffer && (

          <div

            style={{
              ...panel,
              background: colors.light
            }}

          >

            <small>Ausgewähltes Angebot</small>

            <h2 style={{ margin: '8px 0' }}>

              {linkedOffer.title}

            </h2>

            <Link

              href={`/admin/angebote/${linkedOffer.id}`}

              style={secondaryButton}

              onClick={event => {

                if (!canLeave()) {

                  event.preventDefault();

                }

              }}

            >

              Angebot bearbeiten →

            </Link>

          </div>

        )}

        <div style={actions}>

          <button

            type="button"

            disabled={busy}

            style={button}

            onClick={() =>

              newSession(
                offerFilter === 'all'
                  ? undefined
                  : offerFilter
              )

            }

          >

            + Neuer Termin

          </button>

          <button

            type="button"

            disabled={busy || dirty}

            style={secondaryButton}

            onClick={() => {

              setMessage('');

              void loadData();

            }}

          >

            ↻ Aktualisieren

          </button>

        </div>

      </div>


      {/* NAVIGATION */}

      <div

        style={{
          ...grid,
          marginBottom: 25
        }}

      >

        <div

          style={{
            ...panel,
            background: colors.light,
            marginBottom: 0
          }}

        >

          <h2>📅 Einzeltermine</h2>

          <p>

            Einzelne Veranstaltungen und
            Kurstermine verwalten.

          </p>

          <strong>Aktueller Bereich</strong>

        </div>

        <div

          style={{
            ...panel,
            marginBottom: 0
          }}

        >

          <h2>↻ Wiederkehrende Termine</h2>

          <p>

            Tägliche, wöchentliche oder
            monatliche Terminserien erstellen.

          </p>

          <Link

            href={seriesHref}

            style={button}

            onClick={event => {

              if (!canLeave()) {

                event.preventDefault();

              }

            }}

          >

            Terminserien öffnen →

          </Link>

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
                ? colors.red
                : colors.green
          }}

        >

          {message}

        </div>

      )}


      {/* TERMINEDITOR */}

      {editorOpen && (

        <div style={panel}>

          <h2>

            {editingId

              ? '📅 Termin bearbeiten'

              : '📅 Neuen Termin erstellen'}

          </h2>

          {dirty && (

            <p style={{ color: colors.brown }}>

              Ungespeicherte Änderungen

            </p>

          )}

          {editingSession?.recurrence_id && (

            <div

              style={{
                background: colors.light,
                padding: 15,
                borderRadius: 15,
                marginBottom: 20
              }}

            >

              Dieser Termin gehört zu einer
              Terminserie. Änderungen betreffen
              nur diesen einzelnen Termin.

            </div>

          )}

          <fieldset

            disabled={busy}

            style={{
              border: 0,
              padding: 0,
              margin: 0,
              minWidth: 0
            }}

          >


            {/* ANGEBOT */}

            <label

              style={{
                display: 'block',
                marginBottom: 22
              }}

            >

              <strong>Angebot auswählen *</strong>

              <select

                value={form.offer_id}

                disabled={!!editingId || busy}

                onChange={event =>

                  selectOffer(event.target.value)

                }

                style={{
                  ...field,
                  marginTop: 8
                }}

              >

                <option value="">

                  Angebot auswählen

                </option>

                {offers

                  .filter(
                    item =>
                      item.status !== 'archived' ||
                      item.id === form.offer_id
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


            {/* DATUM UND UHRZEIT */}

            <h3>Datum und Uhrzeit</h3>

            <p style={{ fontSize: 13 }}>

              Alle Uhrzeiten entsprechen der
              Schweizer Zeitzone (Europe/Zurich).

            </p>

            <div style={grid}>

              {dateField(
                'Beginn *',
                'starts_at'
              )}

              {dateField(
                'Ende *',
                'ends_at'
              )}

            </div>

            <p style={{ fontSize: 13 }}>

              Das Ende wird beim Ändern des
              Beginns automatisch anhand der
              Angebotsdauer berechnet und kann
              individuell angepasst werden.

            </p>


            {/* VERANSTALTUNGSORT */}

            <h3>Veranstaltungsort</h3>

            <input

              type="text"

              value={form.location}

              placeholder="z. B. RUNA NATURA Naturatelier"

              onChange={event =>

                update(
                  'location',
                  event.target.value
                )

              }

              style={field}

            />


            {/* TEILNEHMER UND PREIS */}

            <h3>Teilnehmer und Preis</h3>

            <div style={grid}>

              <label>

                <strong>

                  Maximale Teilnehmerzahl *

                </strong>

                <input

                  type="number"

                  min={
                    selectedOffer?.min_participants
                    || 1
                  }

                  max={
                    selectedOffer?.max_participants
                    || 10000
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

                  style={{
                    ...field,
                    marginTop: 8
                  }}

                />

              </label>

              <label>

                <strong>

                  Individueller Preis in CHF

                </strong>

                <input

                  type="number"

                  min={0}

                  step={0.01}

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

                  style={{
                    ...field,
                    marginTop: 8
                  }}

                />

              </label>

            </div>

            {selectedOffer && (

              <p style={{ fontSize: 13 }}>

                Standardpreis:

                {' '}

                {formatPrice(selectedOffer.price)}

                . Bleibt der individuelle Preis
                leer, wird der Standardpreis
                verwendet.

              </p>

            )}


            {/* BUCHUNGSFRISTEN */}

            <h3>📅 Buchungszeitraum</h3>

            <div style={grid}>

              {dateField(
                'Buchungsbeginn',
                'booking_opens_at'
              )}

              {dateField(
                'Buchungsschluss',
                'booking_closes_at'
              )}

            </div>

            <p style={{ fontSize: 13 }}>

              Ohne Buchungsbeginn gilt keine
              zusätzliche zeitliche Einschränkung
              für die Öffnung der Buchung.

              Ohne Buchungsschluss gilt die
              Buchungsfrist des Angebots.

            </p>


            {/* INTERNE NOTIZEN */}

            <h3>🔒 Interne Notizen</h3>

            <textarea

              rows={4}

              value={form.internal_notes}

              placeholder="Interne Informationen zum Termin ..."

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

            <p style={{ fontSize: 13 }}>

              Diese Notizen sind nur für die
              Administration sichtbar.

            </p>


            {/* SPEICHERN */}

            <div

              style={{
                ...actions,
                marginTop: 25
              }}

            >

              <button

                type="button"

                disabled={busy}

                style={secondaryButton}

                onClick={() =>

                  void saveSession('draft')

                }

              >

                {form.status === 'scheduled'

                  ? 'In Entwurf zurücksetzen'

                  : 'Entwurf speichern'}

              </button>

              <button

                type="button"

                disabled={busy}

                style={button}

                onClick={() =>

                  void saveSession('scheduled')

                }

              >

                {busy

                  ? 'Bitte warten ...'

                  : editingId &&
                    form.status === 'scheduled'

                    ? 'Änderungen speichern'

                    : '✓ Termin planen'}

              </button>

              <button

                type="button"

                disabled={busy}

                style={{
                  ...button,
                  background: colors.brown
                }}

                onClick={closeEditor}

              >

                Abbrechen

              </button>

            </div>

          </fieldset>

        </div>

      )}


      {/* STATISTIK */}

      <div

        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(135px, 1fr))',
          gap: 15,
          marginBottom: 25
        }}

      >

        {statistics.map(item => (

          <button

            key={item.label}

            type="button"

            disabled={busy}

            onClick={() =>

              applyStatistic(
                item.status,
                item.period,
                item.type
              )

            }

            style={{
              ...panel,
              marginBottom: 0,
              cursor: 'pointer',
              color: colors.green,
              fontFamily: 'inherit',
              textAlign: 'center',

              background:

                statusFilter === item.status &&
                periodFilter === item.period &&
                typeFilter === item.type

                  ? colors.light

                  : 'rgba(255,255,255,.75)'
            }}

          >

            <strong

              style={{
                display: 'block',
                fontSize: 30,
                color: colors.olive
              }}

            >

              {item.count}

            </strong>

            <span style={{ fontSize: 13 }}>

              {item.label}

            </span>

          </button>

        ))}

      </div>


      {/* SUCHE UND FILTER */}

      <div style={panel}>

        <h2>🔍 Termine suchen und filtern</h2>

        <input

          type="search"

          value={search}

          placeholder="Angebot, Datum oder Veranstaltungsort suchen ..."

          onChange={event => {

            setSearch(event.target.value);
            setVisibleCount(30);

          }}

          style={{
            ...field,
            marginBottom: 20
          }}

        />

        <div style={grid}>


          {/* ANGEBOTSFILTER */}

          <label>

            <strong>Angebot</strong>

            <select

              value={offerFilter}

              onChange={event => {

                setOfferFilter(
                  event.target.value
                );

                setVisibleCount(30);

              }}

              style={{
                ...field,
                marginTop: 8
              }}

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

                  {offer.status === 'archived'
                    ? ' (Archiviert)'
                    : ''}

                </option>

              ))}

            </select>

          </label>


          {/* STATUSFILTER */}

          <label>

            <strong>Status</strong>

            <select

              value={statusFilter}

              onChange={event => {

                setStatusFilter(
                  event.target.value
                );

                setVisibleCount(30);

              }}

              style={{
                ...field,
                marginTop: 8
              }}

            >

              <option value="all">

                Alle Status

              </option>

              <option value="draft">

                Entwürfe

              </option>

              <option value="scheduled">

                Geplant

              </option>

              <option value="cancelled">

                Abgesagt

              </option>

              <option value="completed">

                Abgeschlossen

              </option>

            </select>

          </label>


          {/* ZEITRAUM */}

          <label>

            <strong>Zeitraum</strong>

            <select

              value={periodFilter}

              onChange={event => {

                setPeriodFilter(
                  event.target.value
                );

                setVisibleCount(30);

              }}

              style={{
                ...field,
                marginTop: 8
              }}

            >

              <option value="all">

                Alle Zeiträume

              </option>

              <option value="future">

                Zukünftige Termine

              </option>

              <option value="current">

                Laufende Termine

              </option>

              <option value="past">

                Vergangene Termine

              </option>

            </select>

          </label>


          {/* TERMINART */}

          <label>

            <strong>Terminart</strong>

            <select

              value={typeFilter}

              onChange={event => {

                setTypeFilter(
                  event.target.value
                );

                setVisibleCount(30);

              }}

              style={{
                ...field,
                marginTop: 8
              }}

            >

              <option value="all">

                Alle Terminarten

              </option>

              <option value="single">

                Einzeltermine

              </option>

              <option value="series">

                Serientermine

              </option>

            </select>

          </label>


          {/* SORTIERUNG */}

          <label>

            <strong>Sortierung</strong>

            <select

              value={sortOrder}

              onChange={event => {

                setSortOrder(
                  event.target.value
                );

                setVisibleCount(30);

              }}

              style={{
                ...field,
                marginTop: 8
              }}

            >

              <option value="ascending">

                Früheste Termine zuerst

              </option>

              <option value="descending">

                Späteste Termine zuerst

              </option>

            </select>

          </label>

        </div>

        <div

          style={{
            ...actions,
            marginTop: 20
          }}

        >

          <button

            type="button"

            style={secondaryButton}

            onClick={resetFilters}

          >

            Filter zurücksetzen

          </button>

          <span style={{ fontSize: 14 }}>

            {filtered.length} Termine gefunden

          </span>

        </div>

      </div>


      {/* TERMINLISTE */}

      <h2>Bestehende Termine</h2>

      {filtered.length === 0 && (

        <div

          style={{
            ...panel,
            textAlign: 'center'
          }}

        >

          <h3>Keine Termine gefunden</h3>

          <p>

            Erstelle einen neuen Termin oder
            ändere die Filtereinstellungen.

          </p>

          <button

            type="button"

            disabled={busy}

            style={button}

            onClick={() =>

              newSession(
                offerFilter === 'all'
                  ? undefined
                  : offerFilter
              )

            }

          >

            + Neuer Termin

          </button>

        </div>

      )}

      {filtered

        .slice(0, visibleCount)

        .map(session => {

          const offer = offers.find(
            item => item.id === session.offer_id
          );

          const start =
            new Date(session.starts_at);

          const day = new Intl.DateTimeFormat(
            'de-CH',
            {
              timeZone: 'Europe/Zurich',
              day: '2-digit'
            }
          ).format(start);

          const month = new Intl.DateTimeFormat(
            'de-CH',
            {
              timeZone: 'Europe/Zurich',
              month: 'short'
            }
          ).format(start);

          const price =
            session.price_override ??
            offer?.price;

          const sameDay =
            formatDate(session.starts_at) ===
            formatDate(session.ends_at);

          const archived =
            offer?.status === 'archived';

          return (

            <article

              id={`termin-${session.id}`}

              key={session.id}

              style={{
                ...panel,
                scrollMarginTop: 30
              }}

            >

              <div

                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-start',
                  gap: 20
                }}

              >


                {/* DATUMSKACHEL */}

                <div

                  style={{
                    background: colors.light,
                    borderRadius: 18,
                    minWidth: 85,
                    padding: 15,
                    textAlign: 'center'
                  }}

                >

                  <strong

                    style={{
                      display: 'block',
                      fontSize: 32,
                      color: colors.olive
                    }}

                  >

                    {day}

                  </strong>

                  <span>{month}</span>

                </div>


                {/* TERMININFORMATIONEN */}

                <div

                  style={{
                    flex: '1 1 240px',
                    minWidth: 0
                  }}

                >

                  <div style={actions}>

                    <span

                      style={{
                        background:
                          statusColors[session.status],
                        padding: '6px 12px',
                        borderRadius: 20,
                        fontSize: 12
                      }}

                    >

                      {statusLabels[session.status]}

                    </span>

                    {session.recurrence_id && (

                      <span

                        style={{
                          background: colors.light,
                          padding: '6px 12px',
                          borderRadius: 20,
                          fontSize: 12
                        }}

                      >

                        ↻ Serientermin

                      </span>

                    )}

                    {session.is_modified && (

                      <span

                        style={{
                          color: colors.brown,
                          fontSize: 12
                        }}

                      >

                        Individuell angepasst

                      </span>

                    )}

                    {archived && (

                      <span

                        style={{
                          color: colors.brown,
                          fontSize: 12
                        }}

                      >

                        Angebot archiviert

                      </span>

                    )}

                  </div>

                  <h2

                    style={{
                      margin: '12px 0',
                      overflowWrap: 'anywhere'
                    }}

                  >

                    {offer?.title ||
                      'Unbekanntes Angebot'}

                  </h2>

                  <p>

                    <strong>

                      {formatDate(session.starts_at)}

                    </strong>

                  </p>

                  <p>

                    🕒 {formatTime(session.starts_at)}

                    {' – '}

                    {!sameDay && (

                      <>

                        {formatDate(session.ends_at)}

                        {', '}

                      </>

                    )}

                    {formatTime(session.ends_at)}

                    {' Uhr'}

                  </p>

                  <p>

                    📍 {

                      session.location ||

                      offer?.location ||

                      'Kein Veranstaltungsort angegeben'

                    }

                  </p>

                  <p>

                    👥 Max. {session.max_participants}

                    {' '}Personen

                  </p>

                  <p

                    style={{
                      color: colors.olive,
                      fontWeight: 700
                    }}

                  >

                    {price === undefined

                      ? 'Preis nicht verfügbar'

                      : formatPrice(price)}

                    {session.price_override !== null

                      ? ' · Individueller Terminpreis'

                      : ' · Standardpreis'}

                  </p>

                </div>

              </div>


              {/* BUCHUNGSZEITRAUM */}

              <div

                style={{
                  background: colors.cream,
                  borderRadius: 15,
                  padding: 15,
                  marginTop: 15,
                  fontSize: 13
                }}

              >

                <strong>Buchungszeitraum</strong>

                <p>

                  Beginn:

                  {' '}

                  {session.booking_opens_at

                    ? formatDateTime(
                        session.booking_opens_at
                      )

                    : 'Keine zusätzliche Einschränkung'}

                </p>

                <p>

                  Schluss:

                  {' '}

                  {session.booking_closes_at

                    ? formatDateTime(
                        session.booking_closes_at
                      )

                    : 'Gemäss Buchungsfrist des Angebots'}

                </p>

              </div>


              {/* URSPRÜNGLICHER SERIENTERMIN */}

              {session.original_starts_at &&

                Date.parse(
                  session.original_starts_at
                ) !==

                Date.parse(
                  session.starts_at
                ) && (

                <p

                  style={{
                    fontSize: 13,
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


              {/* ABSAGEINFORMATIONEN */}

              {session.status === 'cancelled' && (

                <div

                  style={{
                    background: '#FBE8E4',
                    padding: 15,
                    borderRadius: 15,
                    marginTop: 15,
                    color: colors.red
                  }}

                >

                  <strong>Termin abgesagt</strong>

                  {session.cancelled_at && (

                    <p>

                      Abgesagt am:

                      {' '}

                      {formatDateTime(
                        session.cancelled_at
                      )}

                    </p>

                  )}

                  {session.cancellation_reason && (

                    <p>

                      Grund:

                      {' '}

                      {session.cancellation_reason}

                    </p>

                  )}

                </div>

              )}


              {/* INTERNE NOTIZEN */}

              {session.internal_notes && (

                <details

                  style={{
                    marginTop: 18,
                    fontSize: 14
                  }}

                >

                  <summary

                    style={{
                      cursor: 'pointer',
                      color: colors.olive
                    }}

                  >

                    🔒 Interne Notizen anzeigen

                  </summary>

                  <p

                    style={{
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere'
                    }}

                  >

                    {session.internal_notes}

                  </p>

                </details>

              )}


              {/* TERMINAKTIONEN */}

              <div

                style={{
                  ...actions,
                  marginTop: 22
                }}

              >

                {!archived &&

                  ['draft', 'scheduled']

                    .includes(session.status) && (

                  <button

                    type="button"

                    disabled={busy}

                    style={button}

                    onClick={() =>

                      editSession(session)

                    }

                  >

                    Bearbeiten

                  </button>

                )}

                {['draft', 'scheduled']

                  .includes(session.status) && (

                  <button

                    type="button"

                    disabled={busy}

                    style={dangerButton}

                    onClick={() =>

                      void changeStatus(
                        session,
                        'cancelled'
                      )

                    }

                  >

                    Termin absagen

                  </button>

                )}

                {session.status === 'scheduled' &&

                  Date.parse(session.ends_at) <=

                    Date.now() && (

                  <button

                    type="button"

                    disabled={busy}

                    style={secondaryButton}

                    onClick={() =>

                      void changeStatus(
                        session,
                        'completed'
                      )

                    }

                  >

                    ✓ Abschliessen

                  </button>

                )}

                {session.status === 'cancelled' &&

                  !archived && (

                  <button

                    type="button"

                    disabled={busy}

                    style={secondaryButton}

                    onClick={() =>

                      void changeStatus(
                        session,
                        'draft'
                      )

                    }

                  >

                    ↻ Wiederherstellen

                  </button>

                )}

                {session.recurrence_id && (

                  <Link

                    href={
                      `/admin/termine/serien?offer=${encodeURIComponent(session.offer_id)}`
                    }

                    style={secondaryButton}

                    onClick={event => {

                      if (!canLeave()) {

                        event.preventDefault();

                      }

                    }}

                  >

                    Terminserien

                  </Link>

                )}

                {offer && (

                  <Link

                    href={
                      `/admin/angebote/${offer.id}`
                    }

                    style={secondaryButton}

                    onClick={event => {

                      if (!canLeave()) {

                        event.preventDefault();

                      }

                    }}

                  >

                    Zum Angebot →

                  </Link>

                )}

              </div>

            </article>

          );

        })}


      {/* WEITERE TERMINE */}

      {visibleCount < filtered.length && (

        <div

          style={{
            textAlign: 'center',
            margin: '25px 0'
          }}

        >

          <p>

            {Math.min(
              visibleCount,
              filtered.length
            )}

            {' '}von {filtered.length}

            {' '}Terminen angezeigt

          </p>

          <button

            type="button"

            style={button}

            onClick={() =>

              setVisibleCount(
                previous => previous + 30
              )

            }

          >

            Weitere Termine anzeigen

          </button>

        </div>

      )}


      {/* ABSCHLUSS */}

      <p

        style={{
          textAlign: 'center',
          fontSize: 13,
          color: colors.olive,
          marginTop: 30
        }}

      >

        RUNA NATURA · Terminverwaltung

      </p>

    </section>

  );

}
