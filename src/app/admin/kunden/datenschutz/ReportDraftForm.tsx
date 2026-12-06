'use client';

import { useActionState, useState } from 'react';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { privacyReportOutline } from '../../../../lib/privacy-report-outline';
import ReportDraftSource, { type ReportSourceSelection } from './ReportDraftSource';
import { savePrivacyReportDraft } from './actions';
import styles from './privacy.module.css';

export default function ReportDraftForm({ caseId, reference, initial, revision, date, requestType, sources }: {
  caseId: string;
  reference: number | string;
  initial: string;
  revision: number;
  date: string;
  requestType: string;
  sources: ReportSourceSelection[];
}) {
  const [text, setText] = useState(initial);
  const [message, action, pending] = useActionState(savePrivacyReportDraft, '');
  useUnsavedChanges({ hasChanges: text !== initial, saving: pending });
  const mayInsert = !text.trim() && !pending;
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
    {sources.filter(source => source.count !== 0).map(source => (
      <ReportDraftSource key={source.source} caseId={caseId} {...source}
        text={text} onChange={setText} saving={pending} />
    ))}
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
