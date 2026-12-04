'use client';

import { useActionState } from 'react';
import styles from '../../../mitglieder/members.module.css';
import local from '../hub.module.css';
import { adoptModelReport } from '../aufgaben/actions';
import { runBusinessAnalysis, type AnalysisState } from './actions';

const initialState: AnalysisState = {};
const date = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Zurich'});

export default function RunAnalysis({ revision, provider, model, external, canIncludeActivity }: {
  revision: number; provider: string; model: string; external: boolean; canIncludeActivity: boolean
}) {
  const [state,action,pending] = useActionState(runBusinessAnalysis.bind(null,revision),initialState);
  return <>
    <p>Zugewiesenes Modell · {provider} · {model}</p>
    <form action={action} className={local.form}>
      {canIncludeActivity && <label className={local.toggle}>
        <input type="checkbox" name="activity" />
        Kennzahlen zu Lernwelt, Audiothek, Community und Workshops einbeziehen
      </label>}
      {external && <label className={local.toggle}>
        <input type="checkbox" name="consent" required />
        Ich erlaube für diesen Aufruf die Übermittlung aggregierter interner Kennzahlen an {provider}.
      </label>}
      <button className={styles.primary} disabled={pending}>Modellanalyse starten</button>
      {pending && <p role="status">Die Kennzahlen werden analysiert …</p>}
    </form>
    {state.error && <p role="alert" className={styles.notice}>{state.error}</p>}
    {state.report && <article className={styles.card} aria-live="polite">
      <h3>Modellbericht</h3>
      <p>{state.report.model} · Datenstand <time dateTime={state.report.date}>{date.format(new Date(state.report.date))}</time></p>
      <p className={styles.materialText}>{state.report.text}</p>
      <form action={adoptModelReport}>
        <input type="hidden" name="report" value={state.report.text} />
        <button className={styles.secondary}>Bericht als Aufgabe übernehmen</button>
      </form>
    </article>}
  </>;
}
