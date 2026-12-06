'use client';

import { compassAlignments, readCompassAlignment } from '../../../lib/compass-alignment';
import { useState, type ReactNode } from 'react';
import { questionKinds, questionOptions, recommendationKinds, type CompassChoice, type CompassCondition, type CompassDefinition, type CompassQuestion, type CompassRecommendation } from '../../../lib/compass-definition';
import type { CompassDraft, compassEditorTargets } from '../../../lib/runa-compass';
import styles from '../../mitglieder/members.module.css';
import { saveCompass } from './actions';

const id=()=>crypto.randomUUID();
type Row={id:string};
function changeItem<T extends Row>(rows: T[], rowId: string, update: Partial<T>) {
  return rows.map(row=>row.id===rowId?{...row,...update}:row);
}

function Text({label,value,onChange,rows,max=240}: {
  label:string;value:string;onChange:(v:string)=>void;rows?:number;max?:number;
}) {
  return <label>{label}{rows
    ? <textarea maxLength={max} rows={rows} value={value} onChange={e=>onChange(e.target.value)} />
    : <input maxLength={max} value={value} onChange={e=>onChange(e.target.value)} />}</label>;
}

function Controls<T extends Row>({items,row,onChange,duplicate=old=>({...old,id:id()})}: {
  items:T[];row:T;onChange:(v:T[])=>void;duplicate?:(v:T)=>T;
}) {
  const index=items.findIndex(x=>x.id===row.id);
  function move(offset:number) {
    const next=items.slice();
    [next[index],next[index+offset]]=[next[index+offset],next[index]];
    onChange(next);
  }
  return <div className={styles.materialActions}>
    <button className={styles.secondary} type="button" disabled={index===0} onClick={()=>move(-1)}>Nach oben</button>
    <button className={styles.secondary} type="button" disabled={index===items.length-1} onClick={()=>move(1)}>Nach unten</button>
    <button className={styles.secondary} type="button" onClick={()=>onChange([...items.slice(0,index+1),duplicate(row),...items.slice(index+1)])}>Duplizieren</button>
    <button className={styles.secondary} type="button" onClick={()=>onChange(items.filter(x=>x.id!==row.id))}>Entfernen</button>
  </div>;
}

function EditorSection({title,children}: {title:string;children:ReactNode}) {
  return <details className={styles.savedPreview}><summary>{title}</summary>{children}</details>;
}

const newChoice=(label=''):CompassChoice=>({id:id(), label, topicId:'', points:1,image:''});

export default function CompassEditor({draft,packages,targets}: {
  draft:CompassDraft;packages:{id:string;name:string}[];targets:Awaited<ReturnType<typeof compassEditorTargets>>;
}) {
  const [d,set]=useState(draft.definition);
  const [audience,setAudience]=useState(draft.audience);
  const patch=(v:Partial<CompassDefinition>)=>set(previous=>({...previous,...v}));
  const themes=(v:CompassDefinition['themes'])=>patch({themes:v});
  const goals=(v:CompassDefinition['goals'])=>patch({goals:v});
  const questions=(v:CompassDefinition['questions'])=>patch({questions:v});
  const recommendations=(v:CompassDefinition['recommendations'])=>patch({recommendations:v});
  const topic=(value:string,change:(x:string)=>void)=><label>Themenbereich
    <select value={value} onChange={e=>change(e.target.value)}>
      <option value="">Keine Zuordnung</option>{d.themes.map(t=><option key={t.id} value={t.id}>{t.title || 'Neues Thema'}</option>)}
    </select>
  </label>;
  const enabled=(value:boolean,change:(v:boolean)=>void)=><label className={styles.memberConsent}>
    <input type="checkbox" checked={value} onChange={e=>change(e.target.checked)} /><span>Aktiv</span>
  </label>;
  const condition=(value:CompassCondition|null|undefined,change:(x:CompassCondition|null)=>void,prior:CompassQuestion[])=><label>Nur bei vorheriger Antwort
    <select value={value ? value.questionId+'/'+value.choiceId : ''} onChange={e=>{
      const [questionId,choiceId]=e.target.value.split('/');
      change(questionId&&choiceId?{questionId,choiceId}:null);
    }}>
      <option value="">Ohne Bedingung</option>
      {prior.flatMap(q=>questionOptions(q,d.goals).map(c=>(
        <option key={q.id+'/'+c.id} value={q.id+'/'+c.id}>{q.title || 'Neue Frage'} · {c.label || 'Neue Antwort'}</option>
      )))}
    </select>
  </label>;

  const ids=new Set(d.themes.map(t=>t.id));
  const validTopic=(value:string)=>ids.has(value)?value:'';
  const ruleExists=(rule:CompassCondition|null|undefined,prior:CompassQuestion[])=>Boolean(rule && prior.some(q=>q.id===rule.questionId
    && questionOptions(q,d.goals).some(c=>c.id===rule.choiceId)));
  const clean:CompassDefinition={
    ...d,
    goals:d.goals.map(g=>({...g,topicId:validTopic(g.topicId)})),
    questions:d.questions.map((q,i)=>({...q,topicId:validTopic(q.topicId),choices:q.choices.map(c=>({...c,topicId:validTopic(c.topicId)})),
      enabled:q.enabled&&(!q.when||ruleExists(q.when,d.questions.slice(0,i))),
      when:ruleExists(q.when,d.questions.slice(0,i))?q.when:null
    })),
    recommendations:d.recommendations.map(r=>({...r,topicId:validTopic(r.topicId),when:ruleExists(r.when,d.questions)?r.when:null,
      enabled:r.enabled&&(!r.topicId||ids.has(r.topicId))&&(!r.when||ruleExists(r.when,d.questions))}))
  };

  return (
    <form action={saveCompass.bind(null,draft.slug,draft.revision)}>
      <input type="hidden" name="definition" value={JSON.stringify(clean)} />
      <EditorSection title="Einleitung und Veröffentlichung">
        <Text label="Titel" value={d.title} max={120} onChange={title=>patch({title})} />
        <Text label="Untertitel" value={d.subtitle} max={180} onChange={subtitle=>patch({subtitle})} />
        <Text label="Einleitung und Beschreibung" value={d.intro} rows={5} max={4000} onChange={intro=>patch({intro})} />
        <Text label="Bildpfad der Website (optional)" value={d.image} max={420} onChange={image=>patch({image})} />
        <Text label="Text der Startschaltfläche" value={d.button} max={65} onChange={button=>patch({button})} />
        <Text label="Text unter der Auswertung" value={d.closing} rows={3} max={1800} onChange={closing=>patch({closing})} />
        <label>Zugang
          <select name="audience" value={audience} onChange={e=>setAudience(e.target.value as CompassDraft['audience'])}>
            <option value="public">Öffentlich</option><option value="members">Nur für Mitglieder</option><option value="package">Nur mit bestimmtem Paket</option>
          </select>
        </label>
        {audience==='package' && <label>Mitgliedschaftspaket
          <select name="package" defaultValue={draft.package_id??''} required>
            <option value="">Bitte auswählen</option>{packages.map(pkg=><option value={pkg.id} key={pkg.id}>{pkg.name}</option>)}
          </select>
        </label>}
        <input type="hidden" name="navigation" value={draft.in_navigation?'on':''}/>
        <p><a href="/admin/menue">Kompass in der Menüverwaltung zuordnen</a></p>
        <label className={styles.memberConsent}><input name="home" type="checkbox" defaultChecked={draft.on_home} /><span>Öffentlichen Kompass auf der Startseite vorstellen</span></label>
        {audience === 'public' && <label>Ausrichtung auf der Startseite
          <select value={d.homeAlignment ?? 'left'} onChange={event => patch({ homeAlignment: readCompassAlignment(event.target.value) })}>
            {Object.entries(compassAlignments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
      </EditorSection>
      <EditorSection title="Themen und Auswertung">
        {d.themes.map(t=>{
          const update=(v:Partial<typeof t>)=>themes(changeItem(d.themes,t.id,v));
          return <fieldset className={styles.compassEditorBlock} key={t.id}>
            <legend>{t.title||'Neuer Themenbereich'}</legend>
            <Text label="Thementitel" value={t.title} max={160} onChange={title=>update({title})}/>
            <Text label="Auswertungstext" value={t.description} rows={4} max={2000} onChange={description=>update({description})}/>
            <Text label="Reflexionsimpuls" value={t.prompt} rows={3} max={1600} onChange={prompt=>update({prompt})}/>
            <Text label="Bildpfad" value={t.image} max={420} onChange={image=>update({image})}/>
            {enabled(t.enabled,enabled=>update({enabled}))}
            <Controls items={d.themes} row={t} onChange={themes}/>
          </fieldset>;
        })}
        <button type="button" className={styles.secondary} onClick={()=>themes([...d.themes,{id:id(),title:'',description:'',prompt:'',image:'',enabled:true}])}>Thema hinzufügen</button>
      </EditorSection>
      <EditorSection title="Entwicklungsziele">
        {d.goals.map(g=>{
          const update=(v:Partial<typeof g>)=>goals(changeItem(d.goals,g.id,v));
          return <fieldset className={styles.compassEditorBlock} key={g.id}>
            <legend>{g.title||'Neues Entwicklungsziel'}</legend>
            <Text label="Zieltitel" value={g.title} max={160} onChange={title=>update({title})}/>
            {topic(g.topicId,topicId=>update({topicId}))}
            {enabled(g.enabled,enabled=>update({enabled}))}
            <Controls items={d.goals} row={g} onChange={goals}/>
          </fieldset>;
        })}
        <button type="button" className={styles.secondary} onClick={()=>goals([...d.goals,{id:id(),title:'',topicId:'',enabled:true}])}>Ziel hinzufügen</button>
      </EditorSection>
      <EditorSection title="Fragen und Antworten">
        {d.questions.map((q,i)=>{
          const update=(v:Partial<typeof q>)=>questions(changeItem(d.questions,q.id,v));
          const editableChoices=['single','multiple','binary','image'].includes(q.kind);
          return <fieldset className={styles.compassEditorBlock} key={q.id}>
            <legend>{i+1}. {q.title||'Neue Frage'}</legend>
            <Text label="Frage" value={q.title} onChange={title=>update({title})}/>
            <label>Fragetyp
              <select value={q.kind} onChange={e=>{
                const kind=e.target.value as CompassQuestion['kind'];
                update({kind,choices:kind==='binary' && q.kind!=='binary' ? [newChoice('Ja'),newChoice('Nein')] : q.choices});
              }}>
                {Object.entries(questionKinds).map(([kind,name])=><option key={kind} value={kind}>{name}</option>)}
              </select>
            </label>
            {q.kind==='scale' && topic(q.topicId,topicId=>update({topicId}))}
            {editableChoices && q.choices.map(c=>{
              const option=(v:Partial<typeof c>)=>update({choices:changeItem(q.choices,c.id,v)});
              return <fieldset className={styles.compassEditorBlock} key={c.id}>
                <legend>{c.label||'Antwort'}</legend>
                <Text label="Antworttext" value={c.label} onChange={label=>option({label})}/>
                {topic(c.topicId,topicId=>option({topicId}))}
                <label>Punkte<input type="number" min={-20} max={20} value={c.points} onChange={e=>option({points:Number(e.target.value)})}/></label>
                {q.kind==='image' && <Text label="Bildpfad der Antwort" value={c.image} max={420} onChange={image=>option({image})}/>}
                <Controls items={q.choices} row={c} onChange={choices=>update({choices})}/>
              </fieldset>;
            })}
            {editableChoices && <button type="button" className={styles.secondary} onClick={()=>update({choices:[...q.choices,newChoice()]})}>Antwort hinzufügen</button>}
            {condition(q.when,when=>update({when}),d.questions.slice(0,i))}
            <label className={styles.memberConsent}>
              <input type="checkbox" checked={q.required} onChange={e=>update({required:e.target.checked})}/><span>Pflichtfrage</span>
            </label>
            {enabled(q.enabled,enabled=>update({enabled}))}
            <Controls items={d.questions} row={q} onChange={questions}
              duplicate={old=>({...old,id:id(),choices:old.choices.map(c=>({...c,id:id()}))})}/>
          </fieldset>;
        })}
        <button type="button" className={styles.secondary} onClick={()=>questions([...d.questions,{
          id:id(),title:'',kind:'single',enabled:true,required:true,topicId:'',choices:[newChoice(),newChoice()],when:null
        }])}>Frage hinzufügen</button>
      </EditorSection>
      <EditorSection title="Empfehlungen">
        <label>Maximale Empfehlungen<input type="number" min={1} max={12} value={d.resultLimit} onChange={e=>patch({resultLimit:Number(e.target.value)})}/></label>
        {d.recommendations.map(r=>{
          const update=(v:Partial<typeof r>)=>recommendations(changeItem(d.recommendations,r.id,v));
          return <fieldset className={styles.compassEditorBlock} key={r.id}>
            <legend>{r.label||'Neue Empfehlung'}</legend>
            <Text label="Linktext" value={r.label} max={120} onChange={label=>update({label})} />
            <Text label="Empfehlungstext" value={r.text} max={1600} rows={3} onChange={text=>update({text})} />
            <label>Zieltyp<select value={r.kind} onChange={e=>update({kind:e.target.value as CompassRecommendation['kind'],reference:''})}>
              {Object.entries(recommendationKinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Ziel
              <select value={r.reference} onChange={e=>update({reference:e.target.value})}>
                <option value="">Ziel auswählen</option>
                {r.reference&&!targets[r.kind].some(target=>target.value===r.reference) && (
                  <option value={r.reference}>Derzeit nicht verfügbar</option>
                )}
                {targets[r.kind].map(target=><option key={target.value} value={target.value}>{target.label}</option>)}
              </select>
            </label>
            {topic(r.topicId,topicId=>update({topicId}))}
            <label>Mindestpunktzahl im gewählten Thema<input type="number" min={0} max={3000} value={r.minimum} onChange={e=>update({minimum:Number(e.target.value)})}/></label>
            <label>Priorität<input type="number" min={0} max={1000} value={r.priority} onChange={e=>update({priority:Number(e.target.value)})}/></label>
            {condition(r.when,when=>update({when}),d.questions)}
            {enabled(r.enabled,enabled=>update({enabled}))}
            <Controls items={d.recommendations} row={r} onChange={recommendations}/>
          </fieldset>;
        })}
        <button type="button" className={styles.secondary} onClick={()=>recommendations([...d.recommendations,{
          id:id(),label:'',text:'',kind:'page',reference:'',enabled:true,topicId:'',minimum:1,priority:10,when:null
        }])}>Empfehlung hinzufügen</button>
      </EditorSection>
      <button className={styles.primary} type="submit">Entwurf speichern</button>
    </form>
  );
}
