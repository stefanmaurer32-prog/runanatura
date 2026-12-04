'use client';

import { useActionState } from 'react';
import { stageCompassResult, type CompassTransferState } from '../../app/natur-kompass/transfer-actions';
import styles from '../../app/mitglieder/members.module.css';

const initial:CompassTransferState={};

export default function CompassTransferForm({slug,revision,answers,registration}:{
  slug:string;revision:number;answers:string;registration:boolean;
}) {
  const [state,action,pending]=useActionState(stageCompassResult.bind(null,slug,revision),initial);
  return <details className={styles.savedPreview}>
    <summary>Auswertung für mein Konto vormerken</summary>
    <p>Die Vormerkung gilt bis zu 24 Stunden in diesem Browser. Im Konto kannst du anschliessend entscheiden, ob du sie speicherst.</p>
    <form action={action} className={styles.materialActions}>
      <input type="hidden" name="answers" value={answers}/>
      {state.error&&<p className={styles.notice} role="alert">{state.error}</p>}
      <button type="submit" name="destination" value="login" className={styles.secondary} disabled={pending}>Vormerken und anmelden</button>
      {registration&&<button type="submit" name="destination" value="registration" className={styles.primary} disabled={pending}>Vormerken und registrieren</button>}
    </form>
  </details>;
}
