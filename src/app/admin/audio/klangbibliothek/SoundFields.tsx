import { soundCategories, type SoundTrack } from '../../../../lib/sound-library';
import styles from '../../../mitglieder/members.module.css';

export default function SoundFields({track}:{track?:SoundTrack}) {
  return <>
    <label>Titel<input name="title" required maxLength={140} defaultValue={track?.title}/></label>
    <label>Künstlerin oder Künstler<input name="artist" maxLength={140} defaultValue={track?.artist}/></label>
    <label>Kategorie<input name="category" list="sound-categories" required maxLength={90} defaultValue={track?.category}/></label>
    {!track && <datalist id="sound-categories">{soundCategories.map(category=><option key={category} value={category}/>)}</datalist>}
    <label>Herkunft
      <select name="origin" defaultValue={track?.origin??'own'}>
        <option value="own">Eigene Aufnahme</option><option value="import">Datei aus einer anderen Quelle</option>
      </select>
    </label>
    <label>Quellenlink (HTTPS)<input name="source" type="url" maxLength={900} defaultValue={track?.source_url??''}/></label>
    <label>Lizenz oder Nutzungsvereinbarung<input name="license" maxLength={120} defaultValue={track?.license} placeholder="Eigene Rechte, CC BY 4.0 oder Vertragsname"/></label>
    <label>Lizenznachweis<textarea name="proof" maxLength={3000} rows={3} defaultValue={track?.proof}
      placeholder="Zum Beispiel Fundstelle mit Lizenzversion, Datum und erfassten Rechten"/></label>
    <label className={styles.memberConsent}><input name="commercial" type="checkbox" defaultChecked={track?.commercial}/><span>Kommerzielle Nutzung erlaubt</span></label>
    <label className={styles.memberConsent}><input name="derivatives" type="checkbox" defaultChecked={track?.derivatives}/><span>Bearbeitung und Mischung mit gesprochenen Meditationen erlaubt</span></label>
    <label className={styles.memberConsent}><input name="paid" type="checkbox" defaultChecked={track?.paid}/><span>Bereitstellung in kostenpflichtigen Meditationen und Zugängen erlaubt</span></label>
    <label className={styles.memberConsent}><input name="attribution" type="checkbox" defaultChecked={track?.attribution_required}/><span>Namensnennung erforderlich</span></label>
    <label>Öffentliche Namensnennung<textarea name="credit" maxLength={420} rows={2} defaultValue={track?.credit}
      placeholder="Titel, Künstlerin oder Künstler und falls nötig Hinweis auf die Bearbeitung"/></label>
  </>;
}
