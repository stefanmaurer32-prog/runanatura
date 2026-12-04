'use client';

import { useActionState } from 'react';
import { classifications, routingModes, type ModelReply } from '../../../lib/ai-hub/config';
import styles from '../../mitglieder/members.module.css';
import local from './hub.module.css';
import { compareModels, rateModel } from './actions';

export type ComparisonOption = { key: string; label: string };

export default function ModelComparison({options,revision,knowledgeAgent,externalProviders=[]}: {
  options:ComparisonOption[];revision:number;knowledgeAgent?:string;externalProviders?:{id:string;name:string}[]
}) {
  const [state, action, pending] = useActionState(compareModels.bind(null,revision),{replies:[] as ModelReply[]});
  return (
    <>
      <form action={action} className={local.form}>
        {knowledgeAgent && <input type="hidden" name="knowledgeAgent" value={knowledgeAgent} />}
        <label>Aufgabe<textarea name="prompt" maxLength={4000} rows={4} required placeholder="Aufgabe mit freigegebenen Daten eingeben" /></label>
        <div className={local.columns}>
          <label>Datenstufe<select name="privacy" defaultValue="" required>
            <option value="">Datenstufe auswählen</option>
            {Object.entries(classifications).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Routingmodus<select name="mode" defaultValue="balanced">
            {Object.entries(routingModes).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        <label>Modell bei manueller Auswahl<select name="model" defaultValue="">
          <option value="">Modell auswählen</option>
          {options.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}
        </select></label>
        {options.length > 1 && <label>Modelle für den Parallelvergleich
          <select name="comparison" multiple size={Math.min(5,options.length)}>
            {options.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}
          </select>
        </label>}
        {!knowledgeAgent && externalProviders.length>0 && <fieldset className={local.assignment}>
          <legend>Externe Anbieter für diesen Lauf freigeben</legend>
          <p>Die Freigabe gilt auch für Ersatzmodelle desselben Anbieters. Vertrauliche Daten bleiben lokal.</p>
          {externalProviders.map(({id,name})=><label className={local.toggle} key={id}>
            <input type="checkbox" name="externalProvider" value={id}/> Auftrag an {name} senden
          </label>)}
        </fieldset>}
        <div className={styles.materialActions}>
          <button className={styles.primary} name="action" value="route" disabled={pending}>{knowledgeAgent ? 'Lokales Modell ausführen' : 'Geeignetes Modell ausführen'}</button>
          {options.length > 1 && <button className={styles.secondary} name="action" value="compare" disabled={pending}>Ausgewählte Modelle vergleichen</button>}
        </div>
        {pending && <p role="status">Modelle werden angefragt …</p>}
      </form>
      {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
      {state.replies.length > 0 && <div className={local.results} aria-live="polite">
        {state.replies.map(result=><article key={result.key} className={styles.card}>
          <h3>{result.provider} · {result.model}</h3>
          {result.error ? <p>{result.error}</p> : <>
            <p>{result.ms} ms · {result.cost == null ? 'Keine API-Kosten ausgewiesen' : 'Gemeldete Kosten USD ' + result.cost}</p>
            <p className={styles.materialText}>{result.text}</p>
            <form action={rateModel} className={local.form}>
              <input type="hidden" name="model" value={result.key}/>
              <label>Antwortqualität<select name="quality" defaultValue="3">
                {[1,2,3,4,5].map(value=><option key={value} value={value}>{value} von 5</option>)}
              </select></label>
              <button className={styles.secondary}>Bewertung speichern</button>
            </form>
          </>}
        </article>)}
      </div>}
    </>
  );
}
