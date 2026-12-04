import type { Metadata } from 'next';

import { listAudioCategories, listAudioEntries, listAudioEntitlements, isAudioAdmin, readInsightEmbed, readInsightSource } from '../../../../lib/runa-audio';
import { requireRunaMember } from '../../../../lib/runa-member';
import { formatPrice } from '../../../../lib/public-offers';
import styles from '../../members.module.css';
import AudioLibrary, { type LibraryTrack } from './AudioLibrary';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Audiothek | RUNA NATURA', robots: { index: false, follow: false } };

export default async function AudioLibraryPage() {
  const member = await requireRunaMember();
  const { supabase, user } = member;
  const data = await Promise.all([
    listAudioEntries(member), listAudioCategories(member), listAudioEntitlements(member),
    supabase.from('runa_audio_listening').select('entry_id,favorite,resume_seconds,media_version').eq('user_id', user.id),
    supabase.from('runa_audio_playlists').select('id,name').eq('user_id', user.id).order('created_at'),
    supabase.from('runa_audio_playlist_items').select('playlist_id,entry_id').order('added_at')
  ]).catch(() => null);
  let library: React.ReactNode = <p role="alert">Die Audiothek konnte nicht geladen werden.</p>;
  if (data) {
    const [entries, categories, entitlements, listening, playlists, items] = data;
    if (!listening.error && !playlists.error && !items.error) {
      const granted = new Set(entitlements.map(entry => entry.entry_id));
      const tracks: LibraryTrack[] = entries.map(entry => {
        const widget = entry.kind === 'insight' ? readInsightEmbed(entry.widget_url) : null;
        return {
          id: entry.id, kind: entry.kind === 'insight' ? 'insight' : 'recording', title: entry.title,
          author: entry.author, description: entry.description, categoryId: entry.category_id,
          duration: entry.duration_seconds, hasCover: Boolean(entry.cover_key),
          canPlay: Boolean(entry.uploaded_at) && (!entry.price_rappen || isAudioAdmin(member) || granted.has(entry.id)),
          price: entry.price_rappen ? formatPrice(entry.price_rappen / 100) : null,
          version: entry.uploaded_at ?? '',
          widgetUrl: widget?.widgetUrl ?? null,
          sourceUrl: widget ? readInsightSource(entry.source_url, widget.widgetUrl) ?? readInsightSource(null, widget.widgetUrl) ?? null : null
        };
      });
      library = tracks.length ? (
        <AudioLibrary userId={user.id} tracks={tracks} categories={categories}
          initialListening={listening.data} initialPlaylists={playlists.data} initialItems={items.data} />
      ) : <p>Es sind noch keine Meditationen freigegeben.</p>;
    }
  }

  return (
    <section className={styles.members}>
      <a href="/mitglieder">Zum Mitgliederbereich</a>
      <h1>Audiothek</h1>
      {library}
    </section>
  );
}
