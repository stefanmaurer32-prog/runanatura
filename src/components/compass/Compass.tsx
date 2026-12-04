'use client';

import { useEffect, useRef, useState } from 'react';
import { compassScore, questionOptions, visibleQuestions, type CompassAnswers, type CompassDefinition, type CompassDestination } from '../../lib/compass-definition';
import { saveCompassResult } from '../../app/mitglieder/(geschuetzt)/kompass-ergebnisse/actions';
import styles from '../../app/mitglieder/members.module.css';
import { calendarDateKey } from '../../lib/zurich-calendar';
import GrowthSharing from '../growth/GrowthSharing';
import CompassTransferForm from './CompassTransferForm';

export default function Compass({ definition, destinations, registrationHref, savedResult, guestResult, sharing }: {
  definition: CompassDefinition;
  destinations: Record<string,CompassDestination>;
  registrationHref?: string;
  savedResult?: { slug: string; revision: number };
  guestResult?: { slug: string; revision: number; registration: boolean };
  sharing?: {publicCompassSlug:string|null};
}) {
  const [step,setStep]=useState(-1);
  const [answers,setAnswers]=useState<CompassAnswers>({});
  const title=useRef<HTMLHeadingElement>(null);
  const questions=visibleQuestions(definition,answers);
  const question=questions[step];

  useEffect(()=>{ if(step>=0) title.current?.focus(); },[step]);

  if (step<0) return (
    <section className={styles.profile}>
      {definition.image && <img className={styles.compassIllustration} src={definition.image} alt="" />}
      <h1>{definition.title}</h1>
      {definition.subtitle && <h2>{definition.subtitle}</h2>}
      {definition.intro && <p className={styles.materialText}>{definition.intro}</p>}
      <button className={styles.primary} type="button" onClick={()=>setStep(0)}>{definition.button || 'Kompass starten'}</button>
    </section>
  );

  if (!question) {
    const { scores,recommendations }=compassScore(definition,answers);
    const top=Math.max(1,...scores.values());
    const results=definition.themes.filter(t=>t.enabled && (scores.get(t.id)??0)>0)
      .sort((a,b)=>(scores.get(b.id)??0)-(scores.get(a.id)??0));
    const links=recommendations.filter(rule=>destinations[rule.id]).slice(0,definition.resultLimit);
    const scoredAnswers=JSON.stringify(Object.fromEntries(
      questions.filter(q=>q.kind!=='text').map(q=>[q.id,answers[q.id]??[]])
    ));
    return (
      <section className={styles.view}>
        <h2 ref={title} tabIndex={-1}>Deine Auswertung</h2>
        <p>Die Auswertung dient deiner persönlichen Orientierung und stellt keine Diagnose.</p>
        {results.length===0 && <p>Aus diesen Antworten ergibt sich momentan kein klarer Schwerpunkt.</p>}
        <div className={styles.compassResults}>
          {results.map(theme=>(
            <article key={theme.id}>
              <h3>{theme.title}</h3>
              <progress max={top} value={scores.get(theme.id)??0} aria-label={`Schwerpunkt ${theme.title}`} />
              {theme.image && <img className={styles.compassIllustration} src={theme.image} alt="" />}
              <p>{theme.description}</p>
              {theme.prompt && <p><strong>Dein Impuls</strong><br />{theme.prompt}</p>}
              {definition.goals.filter(g=>g.enabled && g.topicId===theme.id).map(goal=><p key={goal.id}>Mögliches Ziel · {goal.title}</p>)}
            </article>
          ))}
        </div>
        {links.length>0 && (
          <section aria-label="Passende Angebote">
            <h3>Passende Angebote</h3>
            <ul className={styles.materialList}>
              {links.map(rule=>{
                const destination=destinations[rule.id];
                return <li key={rule.id}><div>
                  <a href={destination.href}>{destination.label || 'Mehr erfahren'}</a>
                  {destination.price && <p>{destination.price}</p>}
                  {destination.unlocked && <p>Für dich freigeschaltet</p>}
                  {rule.text && <p>{rule.text}</p>}
                </div></li>;
              })}
            </ul>
          </section>
        )}
        {definition.closing && <p className={styles.materialText}>{definition.closing}</p>}
        {savedResult && <form action={saveCompassResult.bind(null,savedResult.slug,savedResult.revision)} className={styles.materialActions}>
          <input type="hidden" name="answers" value={scoredAnswers} />
          <button type="submit" className={styles.primary}>Auswertung speichern</button>
          <a href="/mitglieder/kompass-ergebnisse">Meine Auswertungen</a>
        </form>}
        {guestResult&&<CompassTransferForm {...guestResult} answers={scoredAnswers}/>}
        {sharing&&<GrowthSharing context="compass" publicCompassSlug={sharing.publicCompassSlug}
          day={calendarDateKey(new Date())} highlight={results[0]?.title}/>}
        <div className={styles.materialActions}>
          {questions.length>0 && <button type="button" className={styles.secondary} onClick={()=>setStep(questions.length-1)}>Antworten prüfen</button>}
          <button type="button" className={styles.secondary} onClick={()=>{setAnswers({});setStep(-1);}}>Neu beginnen</button>
          {registrationHref && <a href={registrationHref}>Freiwillig registrieren</a>}
        </div>
      </section>
    );
  }

  const values=answers[question.id]??[];
  const multiple=question.kind==='multiple'||question.kind==='goals';
  const automatic=!multiple && question.kind!=='text';
  const valid=!question.required || values.some(value=>value.trim());

  function selectAndAdvance(value: string[]) {
    setAnswers(previous=>({...previous,[question.id]:value}));
    setStep(step+1);
  }

  function toggleChoice(choice: string) {
    setAnswers(previous=>{
      const selected=previous[question.id]??[];
      const updated=selected.includes(choice) ? selected.filter(id=>id!==choice) : [...selected,choice];
      return {...previous,[question.id]:updated};
    });
  }

  return (
    <form className={styles.view} onSubmit={event=>{event.preventDefault();if(valid)setStep(step+1);}}>
      <label className={styles.compassProgress}><span>Frage {step+1} von {questions.length}</span><progress value={step+1} max={questions.length} /></label>
      <h2 id="compass-question" ref={title} tabIndex={-1}>{question.title}</h2>
      {!question.required && <p>Freiwillige Frage</p>}
      {automatic && <p id="compass-auto-help">Mit deiner Auswahl geht es direkt weiter.</p>}
      {question.kind==='text' ? (
        <label>Deine Gedanken<textarea maxLength={1500} rows={5} value={values[0]??''}
          onChange={event=>{
            const value=event.target.value;
            setAnswers(previous=>({...previous,[question.id]:[value]}));
          }} /></label>
      ) : (
        <fieldset className={styles.compassChoices} aria-labelledby="compass-question"
          aria-describedby={automatic ? 'compass-auto-help' : undefined} key={question.id}>
          {questionOptions(question,definition.goals).map(choice=>{
            const selected=values.includes(choice.id);
            const content=<>
              {choice.image && <img className={styles.compassIllustration} src={choice.image} alt="" />}
              {choice.label}
            </>;
            return automatic
              ? <button key={choice.id} type="button" aria-current={selected ? 'true' : undefined}
                onClick={()=>selectAndAdvance([choice.id])}>{content}</button>
              : <label key={choice.id}>
                <input type="checkbox" name={question.id} checked={selected} onChange={()=>toggleChoice(choice.id)} />
                {content}
              </label>;
          })}
        </fieldset>
      )}
      <div className={styles.materialActions}>
        <button type="button" className={styles.primary} onClick={()=>setStep(step-1)}>Zurück</button>
        {automatic ? !question.required && <button type="button" className={styles.secondary} onClick={()=>selectAndAdvance([])}>
          Frage überspringen
        </button> : <button type="submit" className={styles.primary} disabled={!valid}>
          {step===questions.length-1 ? 'Ergebnis anzeigen' : 'Weiter'}
        </button>}
      </div>
    </form>
  );
}
