'use client';

import { useState } from 'react';
import { suggestedPrivacyDeadline } from '../../../../lib/privacy-deadline-plan';

export default function PrivacyIntakeDates({ today }: { today: string }) {
  const [receivedOn, setReceivedOn] = useState(today);
  const [manualDueOn, setManualDueOn] = useState<string | null>(null);
  const suggested = suggestedPrivacyDeadline(receivedOn);

  return <>
    <label>Eingangsdatum
      <input type="date" name="received_on" required value={receivedOn}
        onChange={event => setReceivedOn(event.target.value)} />
    </label>
    <div>
      <label>Bearbeitungsfrist
        <input type="date" name="due_on" required min={receivedOn || undefined}
          value={manualDueOn ?? suggested} onChange={event => setManualDueOn(event.target.value)} />
      </label>
      {manualDueOn !== null && suggested && <button className="btn" type="button" onClick={() => setManualDueOn(null)}>
        Fristvorschlag übernehmen
      </button>}
    </div>
  </>;
}
