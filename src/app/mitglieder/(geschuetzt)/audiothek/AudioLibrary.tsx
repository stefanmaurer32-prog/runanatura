'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { createClient } from '../../../../lib/supabase/client';
import InsightTimerPlayer from '../../../../components/InsightTimerPlayer';
import { audioDurationLabel } from '../../../../lib/meditation-format';
import styles from '../../members.module.css';
import OwnMeditationPlayer from './OwnMeditationPlayer';

export type LibraryTrack = {
  id: string; kind: 'recording' | 'insight'; title: string; author: string; description: string;
  categoryId: string | null; duration: number | null; hasCover: boolean; canPlay: boolean; price: string | null;
  soundCredit: { credit: string; source_url: string | null; license: string } | null;
  packageOnly: boolean; packages: string[];
  version: string; widgetUrl: string | null; sourceUrl: string | null;
};
export type Listening = { entry_id: string; favorite: boolean; resume_seconds: number; media_version: string };
export type Playlist = { id: string; name: string };
export type PlaylistItem = { playlist_id: string; entry_id: string };

type Props = {
  userId: string;
  tracks: LibraryTrack[];
  categories: { id: string; name: string }[];
  initialListening: Listening[];
  initialPlaylists: Playlist[];
  initialItems: PlaylistItem[];
  focused?: boolean;
};

export default function AudioLibrary({ userId, tracks, categories, initialListening, initialPlaylists, initialItems, focused = false }: Props) {
  const supabase = useMemo(createClient, []);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [collection, setCollection] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [listening, setListening] = useState(() => new Map(initialListening.map(row => [row.entry_id, row])));
  const [playlists, setPlaylists] = useState(initialPlaylists);
  const [items, setItems] = useState(initialItems);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  const selectedPlaylist = playlists.find(item => item.id === collection);
  const filtered = tracks.filter(track => {
    const matchesQuery = `${track.title} ${track.author} ${track.description}`.toLocaleLowerCase('de-CH')
      .includes(search.trim().toLocaleLowerCase('de-CH'));
    const matchesCategory = !selectedCategory || track.categoryId === selectedCategory;
    const matchesCollection = collection === 'favorites' ? listening.get(track.id)?.favorite
      : selectedPlaylist ? items.some(item => item.playlist_id === selectedPlaylist.id && item.entry_id === track.id) : true;
    return matchesQuery && matchesCategory && matchesCollection;
  });

  function putListening(id: string, patch: Partial<Listening>) {
    setListening(current => {
      const next = new Map(current);
      next.set(id, { entry_id: id, favorite: false, resume_seconds: 0, media_version: '', ...current.get(id), ...patch });
      return next;
    });
  }

  async function favorite(track: LibraryTrack) {
    const favorite = !listening.get(track.id)?.favorite;
    const { error } = await supabase.from('runa_audio_listening').upsert({ user_id: userId, entry_id: track.id, favorite });
    if (error) setNotice('Der Favorit konnte nicht gespeichert werden.');
    else { putListening(track.id, { favorite }); setNotice(favorite ? 'Zu Favoriten hinzugefügt.' : 'Aus Favoriten entfernt.'); }
  }

  async function savePosition(track: LibraryTrack, seconds: number) {
    const patch = { resume_seconds: Math.min(43200, Math.max(0, seconds)), media_version: track.version };
    putListening(track.id, patch);
    const { error } = await supabase.from('runa_audio_listening').upsert({ user_id: userId, entry_id: track.id, ...patch });
    if (error) setNotice('Die Hörposition konnte gerade nicht gespeichert werden.');
  }

  async function markCompleted(track: LibraryTrack) {
    const {error}=await supabase.from('runa_growth_audio_completions')
      .upsert({entry_id:track.id},{onConflict:'user_id,entry_id',ignoreDuplicates:true});
    if (error) setNotice('Die abgeschlossene Meditation konnte gerade nicht erfasst werden.');
  }

  async function newPlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('name')?.toString().trim();
    if (!name || name.length > 80 || pending) return;
    setPending(true);
    const { data, error } = await supabase.from('runa_audio_playlists').insert({ user_id: userId, name }).select('id,name').single();
    setPending(false);
    if (error || !data) { setNotice('Die Playlist konnte nicht erstellt werden.'); return; }
    setPlaylists(previous => [...previous, data]);
    form.reset();
    setNotice('Playlist erstellt.');
  }

  async function removePlaylist(playlist: Playlist) {
    if (!window.confirm(`Playlist «${playlist.name}» entfernen?`)) return;
    const { error } = await supabase.from('runa_audio_playlists').delete().eq('id', playlist.id);
    if (error) { setNotice('Die Playlist konnte nicht entfernt werden.'); return; }
    setPlaylists(previous => previous.filter(row => row.id !== playlist.id));
    setItems(previous => previous.filter(row => row.playlist_id !== playlist.id));
    setCollection('');
    setNotice('Playlist entfernt.');
  }

  async function changePlaylist(track: LibraryTrack, playlistId: string, remove = false) {
    if (!playlistId) return;
    const table = supabase.from('runa_audio_playlist_items');
    const { error } = remove
      ? await table.delete().eq('playlist_id', playlistId).eq('entry_id', track.id)
      : await table.upsert({ playlist_id: playlistId, entry_id: track.id }, { ignoreDuplicates: true });
    if (error) { setNotice('Die Playlist konnte nicht geändert werden.'); return; }
    setItems(previous => {
      const next = previous.filter(item => item.playlist_id !== playlistId || item.entry_id !== track.id);
      return remove ? next : [...next, { playlist_id: playlistId, entry_id: track.id }];
    });
    setNotice(remove ? 'Aus der Playlist entfernt.' : 'Zur Playlist hinzugefügt.');
  }

  return (
    <>
      {!focused && <div className={styles.audioFilters}>
        <label><span>Suchen</span><input value={search} onChange={event => setSearch(event.target.value)} type="search" placeholder="Titel oder Stimme" /></label>
        <label>
          <span>Kategorie</span>
          <select value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
            <option value="">Alle Kategorien</option>
            {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label>
          <span>Sammlung</span>
          <select value={collection} onChange={event => setCollection(event.target.value)}>
            <option value="">Alle Meditationen</option>
            <option value="favorites">Favoriten</option>
            {playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}
          </select>
        </label>
      </div>}
      <details className={styles.savedPreview}>
        <summary>Persönliche Playlists</summary>
        <form onSubmit={newPlaylist} className={styles.audioOptions}>
          <label><span>Name der Playlist</span><input name="name" maxLength={80} required /></label>
          <button type="submit" disabled={pending} className={styles.secondary}>Playlist erstellen</button>
        </form>
        {selectedPlaylist && <button className={styles.secondary} type="button" onClick={() => removePlaylist(selectedPlaylist)}>Ausgewählte Playlist entfernen</button>}
      </details>
      {notice && <p className={styles.audioNotice} role="status">{notice}</p>}
      {!filtered.length && <p>Keine passenden Meditationen gefunden.</p>}
      <div className={styles.audioEntries}>
        {filtered.map(track => {
          const mark = listening.get(track.id);
          const resume = mark?.media_version === track.version ? mark.resume_seconds : 0;
          const category = categories.find(row => row.id === track.categoryId);
          const playable = track.kind === 'insight' ? Boolean(track.widgetUrl) : track.canPlay;
          return (
            <article className={styles.meditationCard} key={track.id} id={`audio-${track.id}`}>
              <div className={styles.meditationHeading}>
                {track.hasCover && <img src={`/mitglieder/audiothek/${track.id}/titelbild`} alt="" loading="lazy" />}
                <div>
                  <p className={styles.meditationMeta}>{[category?.name, track.kind === 'insight' ? 'Insight Timer' : null, track.duration ? `${Math.ceil(track.duration / 60)} Min.` : null, track.price ?? (track.packageOnly ? 'Mitgliedschaftspaket' : track.kind === 'recording' ? 'Kostenlos' : null)].filter(Boolean).join(' · ')}</p>
                  <h2>{track.title}</h2>
                  {track.author && <p>{track.author}</p>}
                </div>
              </div>
              {track.description && <p>{track.description}</p>}
              {track.soundCredit && <p className={styles.meditationMeta}>
                Klang · {track.soundCredit.credit} · {track.soundCredit.license}
                {track.soundCredit.source_url && <> · <a href={track.soundCredit.source_url} target="_blank" rel="noreferrer">Quelle</a></>}
              </p>}
              {(track.packageOnly || track.price) && track.packages.length > 0 && (
                <p>Enthalten in <a href="/mitglieder/mitgliedschaften">{track.packages.join(', ')}</a></p>
              )}
              <div className={styles.audioOptions}>
                {playable && (
                  <button type="button" className={styles.primary} aria-expanded={active === track.id}
                    onClick={() => setActive(current => current === track.id ? null : track.id)}>
                    {active === track.id ? 'Player schliessen' : track.kind === 'insight' ? 'Hörprobe öffnen'
                      : resume > 0 ? `Weiterhören ab ${audioDurationLabel(resume)}` : 'Anhören'}
                  </button>
                )}
                {!playable && track.price && (
                  <a href={`/mitglieder/bestellungen/anfragen?art=audio&angebot=${track.id}`}>Meditation einzeln anfragen</a>
                )}
                {!playable && track.packageOnly && <a href="/mitglieder/mitgliedschaften">Mitgliedschaftspakete ansehen</a>}
                <button type="button" className={styles.secondary} aria-pressed={Boolean(mark?.favorite)} onClick={() => favorite(track)}>
                  {mark?.favorite ? 'Aus Favoriten entfernen' : 'Als Favorit merken'}
                </button>
                {selectedPlaylist ? (
                  <button type="button" className={styles.secondary} onClick={() => changePlaylist(track, selectedPlaylist.id, true)}>Aus Playlist entfernen</button>
                ) : playlists.length > 0 && (
                  <label>
                    <span>Zu Playlist hinzufügen</span>
                    <select value="" onChange={event => changePlaylist(track, event.target.value)}>
                      <option value="" disabled>Playlist wählen</option>
                      {playlists.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {active === track.id && track.kind === 'recording' && track.canPlay && (
                <OwnMeditationPlayer id={track.id} title={track.title} start={resume} duration={track.duration}
                  savePosition={seconds => { void savePosition(track, seconds); }} onComplete={()=>{void markCompleted(track);}} />
              )}
              {active === track.id && track.kind === 'insight' && track.widgetUrl && (
                <InsightTimerPlayer title={track.title} widgetUrl={track.widgetUrl} sourceUrl={track.sourceUrl} />
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
