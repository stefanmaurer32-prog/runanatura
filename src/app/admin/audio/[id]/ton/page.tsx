import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AUDIO_TITLE_LIMIT, getAudioEntry, isAudioId, listAudioCategories, requireAudioAdmin } from '../../../../../lib/runa-audio';
import { listSoundTracks } from '../../../../../lib/sound-library';
import DescriptionFields from '../../DescriptionFields';
import styles from '../../../../mitglieder/members.module.css';
import AudioProcessingForm from './AudioProcessingForm';
import { studioStateSelect, studioStateTable, type StudioState } from './studio-state';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Ton bearbeiten | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function AudioProcessingPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireAudioAdmin();
  const { id } = await params;
  if (!isAudioId(id)) notFound();
  const [entry, categories, sounds, workStates] = await Promise.all([
    getAudioEntry(member, id, true),
    listAudioCategories(member),
    listSoundTracks(member).catch(() => []),
    member.supabase.from(studioStateTable).select(studioStateSelect)
      .eq('entry_id', id).order('created_at', { ascending: false }).order('id', { ascending: false })
  ]);
  const sourceVersion = entry?.audio_key?.split('/').at(-1);
  if (!entry || entry.lifecycle !== 'active' || entry.kind === 'insight' || !entry.uploaded_at || !sourceVersion) notFound();

  const titleSuffix = ' – bearbeitet';
  const draftTitle = entry.title.slice(0, AUDIO_TITLE_LIMIT - titleSuffix.length).trimEnd() + titleSuffix;
  const inherited = sounds.find(track=>track.id===entry.sound_track_id);
  const options = sounds.filter(track=>track.stored && track.reviewed && !track.archived)
    .map(({id,title,artist,category,paid})=>({id,title,artist,category,paid}));
  const sourceUrl = `/mitglieder/audiothek/${id}/audio?vorschau=1`;

  return (
    <section className={styles.members}>
      <a href={`/admin/audio#audio-${id}`}>Zur Meditationsbibliothek</a>
      <h1>Ton bearbeiten</h1>
      <p>{entry.title}</p>
      <AudioProcessingForm key={`${entry.id}:${sourceVersion}`} sourceUrl={sourceUrl} sourceSeconds={entry.duration_seconds} sourceId={entry.id}
        sourceVersion={sourceVersion} workStates={workStates.error ? null : workStates.data as StudioState[]}
        inherited={entry.sound_track_id ? inherited?.title ?? 'Klang aus der Bibliothek' : null} sounds={options}>
        <DescriptionFields entry={{ ...entry, title: draftTitle }} categories={categories} />
      </AudioProcessingForm>
    </section>
  );
}
