'use client';

import { useActionState, useState } from 'react';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { privacyReportOutline } from '../../../../lib/privacy-report-outline';
import ReportDraftSource from './ReportDraftSource';
import { savePrivacyReportDraft } from './actions';
import styles from './privacy.module.css';

export default function ReportDraftForm({ caseId, reference, initial, revision, date, requestType, profileText, bookings, bookingCount, guestBookingCount, canLoadGuestMatches, orders, orderCount, guestOrderCount, memberships, membershipCount, lessons, lessonCount, lessonNotes, lessonNoteCount, audio, audioCount, playlists, playlistCount, compass, compassCount, journalCount, developmentCount, forumCount, canLoadPersonalSources }: {
  caseId: string;
  reference: number | string;
  initial: string;
  revision: number;
  date: string;
  requestType: string;
  profileText: string;
  bookings: { title: string; text: string }[];
  bookingCount?: number;
  guestBookingCount?: number;
  canLoadGuestMatches: boolean;
  orders: { title: string; text: string }[];
  orderCount?: number;
  guestOrderCount?: number;
  memberships: { title: string; text: string }[];
  membershipCount?: number;
  lessons: { title: string; text: string }[];
  lessonCount?: number;
  lessonNotes: { title: string; text: string }[];
  lessonNoteCount?: number;
  audio: { title: string; text: string }[];
  audioCount?: number;
  playlists: { title: string; text: string }[];
  playlistCount?: number;
  compass: { title: string; text: string }[];
  compassCount?: number;
  journalCount?: number;
  developmentCount?: number;
  forumCount?: number;
  canLoadPersonalSources: boolean;
}) {
  const [text, setText] = useState(initial);
  const [message, action, pending] = useActionState(savePrivacyReportDraft, '');
  useUnsavedChanges({ hasChanges: text !== initial, saving: pending });
  const mayInsert = !text.trim() && !pending;
  const withProfile = [text.trimEnd(), profileText].filter(Boolean).join('\n\n');
  return <form action={action}>
    <input type="hidden" name="id" value={caseId} />
    <input type="hidden" name="revision" value={revision} />
    <p>Die Gliederung kann in einen leeren Entwurf eingefügt werden. Ergänze sie mit den tatsächlich geprüften Angaben.</p>
    <div>
      <button type="button" className="btn" disabled={!mayInsert}
        onClick={() => setText(privacyReportOutline({ reference, date, requestType }))}>Gliederung einfügen</button>
      <button type="button" className="btn" disabled={!mayInsert}
        onClick={() => setText(privacyReportOutline({ reference, date, requestType, noRecords: true }))}>Gliederung für keinen Datenfund einfügen</button>
    </div>
    {profileText && <details>
      <summary>Profil- und Kontodaten prüfen und übernehmen</summary>
      <p style={{ whiteSpace: 'pre-wrap' }}>{profileText}</p>
      <button type="button" className="btn"
        disabled={pending || text.includes(profileText) || withProfile.length > 24000}
        onClick={() => setText(withProfile)}>Profil- und Kontodaten an Entwurf anhängen</button>
    </details>}
    <ReportDraftSource caseId={caseId} source="bookings" items={bookings} count={bookingCount}
      text={text} onChange={setText} saving={pending} />
    {canLoadGuestMatches && guestBookingCount !== 0 &&
      <ReportDraftSource caseId={caseId} source="bookings" items={[]} count={guestBookingCount}
        text={text} onChange={setText} saving={pending} loadOnRequest verifyMatch />}
    <ReportDraftSource caseId={caseId} source="orders" items={orders} count={orderCount}
      text={text} onChange={setText} saving={pending} />
    {canLoadGuestMatches && guestOrderCount !== 0 &&
      <ReportDraftSource caseId={caseId} source="orders" items={[]} count={guestOrderCount}
        text={text} onChange={setText} saving={pending} loadOnRequest verifyMatch />}
    <ReportDraftSource caseId={caseId} source="memberships" items={memberships} count={membershipCount}
      text={text} onChange={setText} saving={pending} />
    <ReportDraftSource caseId={caseId} source="lessons" items={lessons} count={lessonCount}
      text={text} onChange={setText} saving={pending} />
    <ReportDraftSource caseId={caseId} source="lessonNotes" items={lessonNotes} count={lessonNoteCount}
      text={text} onChange={setText} saving={pending} />
    <ReportDraftSource caseId={caseId} source="audio" items={audio} count={audioCount}
      text={text} onChange={setText} saving={pending} />
    <ReportDraftSource caseId={caseId} source="playlists" items={playlists} count={playlistCount}
      text={text} onChange={setText} saving={pending} />
    <ReportDraftSource caseId={caseId} source="compass" items={compass} count={compassCount}
      text={text} onChange={setText} saving={pending} />
    {canLoadPersonalSources && journalCount !== 0 &&
      <ReportDraftSource caseId={caseId} source="journal" items={[]} count={journalCount}
        text={text} onChange={setText} saving={pending} loadOnRequest />}
    {canLoadPersonalSources && developmentCount !== 0 &&
      <ReportDraftSource caseId={caseId} source="development" items={[]} count={developmentCount}
        text={text} onChange={setText} saving={pending} loadOnRequest />}
    {canLoadPersonalSources && forumCount !== 0 &&
      <ReportDraftSource caseId={caseId} source="forum" items={[]} count={forumCount}
        text={text} onChange={setText} saving={pending} loadOnRequest />}
    {canLoadPersonalSources &&
      <ReportDraftSource caseId={caseId} source="achievements" items={[]}
        text={text} onChange={setText} saving={pending} loadOnRequest />}
    {canLoadPersonalSources &&
      <ReportDraftSource caseId={caseId} source="workbook" items={[]}
        text={text} onChange={setText} saving={pending} loadOnRequest />}
    {canLoadPersonalSources &&
      <ReportDraftSource caseId={caseId} source="registration" items={[]}
        text={text} onChange={setText} saving={pending} loadOnRequest />}
    <div className={styles.fields}>
      <label>Berichtstext
        <textarea name="body" rows={10} maxLength={24000} required value={text}
          onChange={event => setText(event.target.value)} />
      </label>
    </div>
    <details>
      <summary>Vorschau des Berichtsentwurfs</summary>
      <p>Runa Natura · Datenschutzbericht · Vorgang {reference}</p>
      <p style={{ whiteSpace: 'pre-wrap' }}>{text || 'Noch kein Berichtstext eingegeben.'}</p>
    </details>
    {message && <p role="alert">{message}</p>}
    <button className="btn" disabled={pending}>Berichtsentwurf speichern</button>
  </form>;
}
