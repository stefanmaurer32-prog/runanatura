'use client';

import { useState } from 'react';
import { formatZurichTimeZone, readZurichLocalTimeInput, zurichLocalTimeInstants } from '../../../lib/zurich-local-time';

export default function ReleaseTimeField({ initialTime, initialChoice }: {
  initialTime: string;
  initialChoice?: 'first' | 'second';
}) {
  const [value, setValue] = useState(initialTime);
  const [choice, setChoice] = useState<string>(initialChoice ?? '');
  const instants = zurichLocalTimeInstants(value);

  return <>
    <label>Datum und Uhrzeit (Schweizer Zeit)
      <input name="releaseAt" type="datetime-local" required value={value}
        onChange={event => { setValue(event.target.value); setChoice(''); }} />
    </label>
    {instants.length === 2 && <label>Zeitwahl bei der Zeitumstellung
      <select name="releaseChoice" required value={choice} onChange={event => setChoice(event.target.value)}>
        <option value="">Zeit wählen</option>
        <option value="first">Erstes Auftreten ({formatZurichTimeZone(instants[0])})</option>
        <option value="second">Zweites Auftreten ({formatZurichTimeZone(instants[1])})</option>
      </select>
    </label>}
    {instants.length === 0 && readZurichLocalTimeInput(value) &&
      <p role="status">Diese Uhrzeit wird bei der Zeitumstellung übersprungen.</p>}
  </>;
}
