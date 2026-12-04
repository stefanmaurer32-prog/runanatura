import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../../lib/runa-audio';
import { listSoundTracks } from '../../../../lib/sound-library';
import { audioDurationLabel } from '../../../../lib/meditation-format';
import styles from '../../../mitglieder/members.module.css';
import SoundFields from './SoundFields';
import { saveSoundTrack } from './actions';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Klangbibliothek | RUNA NATURA',robots:{index:false,follow:false}};

const messages=new Map([
  ['importiert','Die Klangdatei wurde privat abgelegt. Prüfe ihre Lizenz, bevor du sie im Studio verwendest.'],
  ['gespeichert','Die Angaben wurden gespeichert.'],
  ['ungueltig','Prüfe Titel, Kategorie und Quellenlink.'],
  ['upload-groesse','Die Klangdatei darf höchstens 40 MB gross sein.'],
  ['upload-ungueltig','Wähle eine gültige MP3-, WAV-, M4A-, OGG- oder FLAC-Datei.'],
  ['upload-fortsetzen','Der Eintrag ist angelegt. Wähle dieselbe Datei nochmals aus, um den Upload abzuschliessen.'],
  ['andere-datei','Wähle beim Fortsetzen dieselbe Datei wie beim ersten Upload.'],
  ['lizenz','Für die Freigabe braucht es Lizenz, Nachweis, die nötigen Nutzungsrechte und bei Bedarf einen Quellenlink und eine Namensnennung.'],
  ['fehler','Die Änderung konnte nicht bestätigt werden.'],
  ['konflikt','Der Titel wurde zwischenzeitlich bearbeitet. Lade die Seite neu.']
]);

function FileSelect() {
  return <label>Audiodatei (bis 40 MB)
    <input name="file" type="file" required accept=".mp3,.wav,.m4a,.ogg,.flac,audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/flac"/>
  </label>;
}

export default async function SoundLibraryPage({searchParams}:{searchParams:Promise<{meldung?:string|string[];suche?:string|string[];ansicht?:string|string[]}>}) {
  const admin=await requireAudioAdmin();
  const [{meldung,suche,ansicht},tracks]=await Promise.all([searchParams,listSoundTracks(admin).catch(()=>null)]);
  const view=ansicht==='archiv'?'archiv':'aktiv';
  const search=typeof suche==='string'?suche.trim().slice(0,120):'';
  const normalized=search.toLocaleLowerCase('de-CH');
  const results=tracks?.filter(track=>track.archived===(view==='archiv') && `${track.title} ${track.artist} ${track.category}`.toLocaleLowerCase('de-CH').includes(normalized));
  const message=typeof meldung==='string'?messages.get(meldung):undefined;
  return <section className={styles.members}>
    <Link href="/admin/audio">Zur Meditationsbibliothek</Link>
    <h1>Klangbibliothek</h1>
    {message&&<p className={styles.notice} role="status">{message}</p>}

    <section className={styles.profile} aria-labelledby="sound-import">
      <h2 id="sound-import">Musik oder Naturgeräusche importieren</h2>
      <form method="post" action="/admin/audio/klangbibliothek/hochladen" encType="multipart/form-data">
        <input type="hidden" name="id" value={crypto.randomUUID()}/>
        <FileSelect/>
        <details className={styles.savedPreview} open>
          <summary>Titel und Lizenz</summary><SoundFields/>
        </details>
        <button type="submit" className={styles.primary}>Privat importieren</button>
      </form>
    </section>

    <section className={styles.profile} aria-labelledby="sounds-list">
      <h2 id="sounds-list">Meine Klangdateien</h2>
      <form method="get" className={styles.materialActions}>
        <label>Titel, Person oder Kategorie suchen<input name="suche" type="search" defaultValue={search} maxLength={120}/></label>
        <label>Ansicht<select name="ansicht" defaultValue={view}>
          <option value="aktiv">Aktive Titel</option><option value="archiv">Archiv</option>
        </select></label>
        <button type="submit" className={styles.secondary}>Filtern</button>
      </form>
      {!results?<p role="alert">Die Klangdateien konnten nicht geladen werden.</p>
        :!results.length?<p>Für diese Auswahl gibt es keine Klangdateien.</p>
        :<ul className={styles.materialCards}>{results.map(track=><li className={styles.card} id={`klang-${track.id}`} key={track.id}>
          <div className={styles.materialHeader}>
            <h3>{track.title}</h3>
            <span className={styles.materialStatus}>{!track.stored?'Datei fehlt':track.reviewed?'Für Mischungen freigegeben':'Lizenz ungeprüft'}</span>
          </div>
          <p>{[track.artist,track.category,audioDurationLabel(track.duration_seconds)].filter(Boolean).join(' · ')}</p>
          {track.stored?<audio className={styles.audioPlayer} controls preload="none" src={`/admin/audio/klangbibliothek/${track.id}/datei`} aria-label={`${track.title} anhören`}/>
            :<form method="post" action="/admin/audio/klangbibliothek/hochladen" encType="multipart/form-data">
              <input type="hidden" name="id" value={track.id}/><FileSelect/>
              <button type="submit" className={styles.secondary}>Upload fortsetzen</button>
            </form>}
          <details className={styles.savedPreview}>
            <summary>Lizenz und Angaben bearbeiten</summary>
            <form action={saveSoundTrack.bind(null,track.id,track.revision)}>
              <SoundFields track={track}/>
              <label className={styles.memberConsent}><input name="reviewed" type="checkbox" defaultChecked={track.reviewed} disabled={!track.stored}/>
                <span>Ich habe die Angaben geprüft und gebe den Titel für Mischungen frei.</span></label>
              <label className={styles.memberConsent}><input name="archived" type="checkbox" defaultChecked={track.archived}/>
                <span>In der Klangbibliothek archivieren</span></label>
              <button type="submit" className={styles.secondary}>Angaben speichern</button>
            </form>
          </details>
        </li>)}</ul>}
    </section>
  </section>;
}
