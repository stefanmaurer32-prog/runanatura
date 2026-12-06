import { memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';

import { listAudioCategories, listAudioEntries, listPlayableAudio, isAudioAdmin, isAudioId, readInsightEmbed, readInsightSource } from '../../../../lib/runa-audio';
import { getMembershipPackages } from '../../../../lib/runa-memberships';
import { isMaterialSlug } from '../../../../lib/runa-courses';
import { memberCourseLessonHref } from '../../../../lib/course-links';
import { isLessonId } from '../../../../lib/course-curriculum';
import { requireRunaMember } from '../../../../lib/runa-member';
import type { SoundCredits } from '../../../../lib/sound-library';
import { formatPrice } from '../../../../lib/public-offers';
import styles from '../../members.module.css';
import AudioLibrary, { type LibraryTrack } from './AudioLibrary';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Audiothek | RUNA NATURA', robots: { index: false, follow: false } };

export default async function AudioLibraryPage({ searchParams }: { searchParams: Promise<{ meditation?: string | string[]; kurs?: string | string[]; lektion?: string | string[] }> }) {
  const [member, { meditation, kurs, lektion }] = await Promise.all([requireRunaMember(), searchParams]);
  const focus = isAudioId(meditation) ? meditation : undefined;
  const courseHref = focus && isMaterialSlug(kurs)
    ? isLessonId(lektion) ? memberCourseLessonHref(kurs, lektion)
      : lektion === undefined ? `/mitglieder/kursmaterial/${kurs}#kursmeditationen` : null
    : null;
  const { supabase, user } = member;
  const data = await Promise.all([
    meditation === undefined || focus ? listAudioEntries(member, false, focus) : [],
    listAudioCategories(member), listPlayableAudio(member, focus),
    getMembershipPackages(member, user.id).catch(() => null),
    supabase.from('runa_audio_listening').select('entry_id,favorite,resume_seconds,media_version').eq('user_id', user.id),
    supabase.from('runa_audio_playlists').select('id,name').eq('user_id', user.id).order('created_at'),
    supabase.from('runa_audio_playlist_items').select('playlist_id,entry_id').order('added_at'),
    supabase.rpc('runa_audio_sound_credits')
  ]).catch(() => null);
  let library: React.ReactNode = <p role="alert">Die Audiothek konnte nicht geladen werden.</p>;
  if (data) {
    const [entries, categories, playable, memberships, listening, playlists, items, soundCredits] = data;
    if (!listening.error && !playlists.error && !items.error) {
      const credits=new Map(((soundCredits.data ?? []) as SoundCredits[]).map(item=>[item.entry_id,item]));
      const packages = new Map(memberships?.packages.map(item => [item.id, item.name]));
      const included = new Map<string, string[]>();
      for (const item of memberships?.audio ?? []) {
        const name = packages.get(item.package_id);
        if (name) included.set(item.entry_id, [...(included.get(item.entry_id) ?? []), name]);
      }
      const tracks: LibraryTrack[] = entries.filter(entry => !soundCredits.error || !entry.sound_track_id).map(entry => {
        const widget = entry.kind === 'insight' ? readInsightEmbed(entry.widget_url) : null;
        return {
          id: entry.id, kind: entry.kind === 'insight' ? 'insight' : 'recording', title: entry.title,
          author: entry.author, description: entry.description, categoryId: entry.category_id,
          duration: entry.duration_seconds, hasCover: Boolean(entry.cover_key),
          canPlay: Boolean(entry.uploaded_at) && (playable.has(entry.id) || isAudioAdmin(member)),
          price: entry.price_rappen ? formatPrice(entry.price_rappen / 100) : null,
          soundCredit: credits.get(entry.id) ?? null,
          packageOnly: entry.package_only, packages: included.get(entry.id) ?? [],
          version: entry.uploaded_at ?? '',
          widgetUrl: widget?.widgetUrl ?? null,
          sourceUrl: widget ? readInsightSource(entry.source_url, widget.widgetUrl) ?? readInsightSource(null, widget.widgetUrl) ?? null : null
        };
      });
      library = tracks.length ? (
        <AudioLibrary key={focus ?? 'all'} userId={user.id} tracks={tracks} categories={categories} focused={Boolean(focus)}
          initialListening={listening.data} initialPlaylists={playlists.data} initialItems={items.data} />
      ) : <p>{meditation === undefined ? 'Es sind noch keine Meditationen freigegeben.' : 'Diese Meditation ist derzeit nicht verfügbar.'}</p>;
    }
  }

  return (
    <section className={styles.members}>
      <a href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</a>
      <h1>Audiothek</h1>
      {courseHref && <p><a href={courseHref} className={memberNavigationItem}>{lektion ? 'Zurück zur Lektion' : 'Zurück zum Lerninhalt'}</a></p>}
      {meditation !== undefined && <p><a href="/mitglieder/audiothek" className={memberNavigationItem}>Alle Meditationen</a></p>}
      <p><a href="/mitglieder/mitgliedschaften" className={memberNavigationItem}>Mitgliedschaftspakete</a></p>
      {library}
    </section>
  );
}
