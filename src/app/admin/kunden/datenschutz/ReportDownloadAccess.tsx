'use client';

import { useActionState } from 'react';
import { issueReportDownload } from './download-actions';

export default function ReportDownloadAccess({ caseId }: { caseId: string }) {
  const [result, action, pending] = useActionState(issueReportDownload, null);

  return <details>
    <summary>Geschützten Downloadzugang vorbereiten</summary>
    <p>Der Link ist 24 Stunden gültig und einmal verwendbar. Gib den Zugangscode über einen separaten Kanal weiter.</p>
    <form action={action}>
      <input type="hidden" name="id" value={caseId} />
      <label><input type="checkbox" name="confirm" value="yes" required /> Einen neuen Zugang für diese Freigabe erstellen und frühere offene Zugänge ersetzen.</label>
      <button className="btn" disabled={pending}>Downloadzugang erstellen</button>
    </form>
    {result && ('error' in result ? <p role="alert">{result.error}</p> : <div role="status">
      <p>Downloadlink: <code style={{ overflowWrap: 'anywhere' }}>{result.url}</code></p>
      <p>Separater Zugangscode: <code>{result.code}</code></p>
    </div>)}
  </details>;
}
