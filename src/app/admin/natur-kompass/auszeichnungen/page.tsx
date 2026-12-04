import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { growthMetrics,type GrowthMetric } from '../../../../lib/runa-growth';
import styles from '../../../mitglieder/members.module.css';
import hub from '../../ki-unternehmenszentrale/hub.module.css';
import { deleteAwardRule,saveAwardRule } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title:'Auszeichnungen verwalten | RUNA NATURA',robots:{index:false,follow:false}};
const messages = new Map([
  ['eingaben','Prüfe Titel, Begleittext und Anzahl.'],['gespeichert','Die Auszeichnung wurde gespeichert.'],
  ['entfernt','Die Auszeichnung wurde entfernt.'],['konflikt','Die Auszeichnung wurde inzwischen geändert.'],
  ['vergeben','Diese Auszeichnung wurde bereits vergeben. Du kannst sie für künftige Vergaben deaktivieren.'],
  ['fehler','Die Auszeichnung konnte gerade nicht gespeichert werden.']
]);

type Rule = {
  id:string;title:string;message:string;symbol:string;metric:GrowthMetric;threshold:number;active:boolean;revision:number;
};

function RuleForm({rule}: {rule?:Rule}) {
  return <>
    <form className={hub.form} action={saveAwardRule.bind(null,rule?.id??'',rule?.revision??0)}>
      <label>Name<input name="title" maxLength={90} defaultValue={rule?.title} required/></label>
      <label>Motivierender Begleittext<textarea name="message" maxLength={220} defaultValue={rule?.message} required/></label>
      <div className={hub.columns}>
        <label>Symbol oder Emoji<input name="symbol" maxLength={12} defaultValue={rule?.symbol}/></label>
        <label>Meilenstein<select name="metric" defaultValue={rule?.metric??'compass'}>
          {Object.entries(growthMetrics).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Benötigte Anzahl<input type="number" name="threshold" min={1} max={10000} defaultValue={rule?.threshold??1} required/></label>
      </div>
      <label className={hub.toggle}><input type="checkbox" name="active" defaultChecked={rule?.active}/> Automatisch vergeben</label>
      <button className={styles.primary}>Auszeichnung speichern</button>
    </form>
    {rule && <details className={styles.savedPreview}>
      <summary>Auszeichnung entfernen</summary>
      <form action={deleteAwardRule.bind(null,rule.id,rule.revision)}>
        <button className={styles.secondary}>Unvergebene Auszeichnung entfernen</button>
      </form>
    </details>}
  </>;
}

export default async function AwardAdmin({searchParams}: {searchParams:Promise<{meldung?:string}>}) {
  const {supabase} = await requireAdminSectionUser();
  const [{meldung},{data,error}] = await Promise.all([
    searchParams,supabase.from('runa_growth_award_rules').select('id,title,message,symbol,metric,threshold,active,revision').order('title')
  ]);
  const message = typeof meldung==='string' ? messages.get(meldung) : null;
  return <section className={`${styles.members} ${hub.hub}`}>
    <Link href="/admin/natur-kompass">Zum Runa Natur Kompass</Link>
    <h1>Auszeichnungen verwalten</h1>
    <p>Aktive Auszeichnungen werden vergeben, sobald ein Mitglied die Bedingung erfüllt und seine Entwicklungsübersicht öffnet.</p>
    {message && <p role="status" className={styles.notice}>{message}</p>}
    {error ? <p role="alert">Die Auszeichnungen konnten nicht geladen werden.</p> : <>
      <details className={styles.card}><summary>Neue Auszeichnung erstellen</summary><RuleForm/></details>
      <ul className={styles.materialList}>{((data??[]) as Rule[]).map(rule=><li key={rule.id}>
        <details className={styles.savedPreview}>
          <summary>{rule.symbol} {rule.title} · {rule.active ? 'Aktiv' : 'Deaktiviert'}</summary>
          <RuleForm rule={rule}/>
        </details>
      </li>)}</ul>
    </>}
  </section>;
}
