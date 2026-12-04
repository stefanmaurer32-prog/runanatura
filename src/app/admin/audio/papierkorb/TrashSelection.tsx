'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import styles from '../../../mitglieder/members.module.css';
import { purgeAudioSelection } from './actions';
import { audioFileSummary, purgeConfirmation, type AudioTrashEntry } from './types';

const dependencyLabels: Record<string, string> = {
  playlists: 'Playlists',
  access: 'persönliche Freischaltungen',
  packages: 'Mitgliedschaftspakete',
  orders: 'offene oder abgeschlossene Bestellungen',
  courses: 'Kurse',
  compass: 'Kompass-Empfehlungen',
  scripts: 'Meditationstexte',
  studio: 'Audio-Arbeitsstände'
};

function DeleteButton({ enabled }: { enabled: boolean }) {
  const { pending } = useFormStatus();
  return <button className={styles.primary} disabled={pending || !enabled}>
    {pending ? 'Löschung wird verarbeitet …' : 'Auswahl endgültig löschen'}
  </button>;
}

export default function TrashSelection({ items }: { items: AudioTrashEntry[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState('');
  const available = items.filter(item => item.blockers.length === 0).map(item => item.entry_id);
  const all = available.length > 0 && available.every(id => selected.includes(id));

  return (
    <form action={purgeAudioSelection}>
      {available.length > 1 && (
        <label className={styles.memberConsent}>
          <input type="checkbox" checked={all} onChange={event => setSelected(event.target.checked ? available : [])}/>
          <span>Alle löschbaren Einträge auf dieser Seite auswählen</span>
        </label>
      )}
      <ul className={styles.materialCards} style={{ width: '100%' }}>
        {items.map(item => {
          const blocked = item.blockers.length > 0;
          return (
            <li key={item.entry_id} className={styles.card}>
              <h3>{item.title}</h3>
              <p>{audioFileSummary(item.file_count, item.bytes)}</p>
              {blocked ? (
                <>
                  <p>Wird verwendet in {item.blockers.map(reason => dependencyLabels[reason] ?? 'einem verknüpften Inhalt').join(', ')}.</p>
                  {item.blockers.includes('studio') && <p>
                    <a href={`/admin/audio?ansicht=papierkorb#audio-${item.entry_id}`}>Meditation zum Bearbeiten der Arbeitsstände wiederherstellen</a>
                  </p>}
                </>
              ) : (
                <label className={styles.memberConsent}>
                  <input type="checkbox" name="target" value={`${item.entry_id}:${item.revision}`}
                    checked={selected.includes(item.entry_id)}
                    onChange={event => {
                      const checked = event.currentTarget.checked;
                      setSelected(current => checked ? [...current, item.entry_id] : current.filter(id => id !== item.entry_id));
                    }}/>
                  <span>«{item.title}» zum Löschen auswählen</span>
                </label>
              )}
            </li>
          );
        })}
      </ul>
      {available.length > 0 && (
        <>
          <p>Die ausgewählten Meditationen und ihre eigenen Dateien werden dauerhaft entfernt.</p>
          <label><span>Zur Bestätigung {purgeConfirmation} eingeben</span>
            <input name="confirmation" autoComplete="off" maxLength={12} value={confirmation}
              onChange={event => setConfirmation(event.target.value)} required/>
          </label>
          <DeleteButton enabled={selected.length > 0 && confirmation.trim().toUpperCase() === purgeConfirmation}/>
        </>
      )}
    </form>
  );
}
