import {
  AUDIO_AUTHOR_LIMIT, AUDIO_DESCRIPTION_LIMIT, AUDIO_TITLE_LIMIT, type AudioCategory, type AudioEntry
} from '../../../lib/runa-audio';

export default function DescriptionFields({ entry, categories, optionalTitle = false }: { entry?: Pick<AudioEntry, 'title' | 'author' | 'description' | 'category_id'>; categories: AudioCategory[]; optionalTitle?: boolean }) {
  return (
    <>
      <label>
        <span>{optionalTitle ? 'Titel (optional bei iframe-Code mit Titel)' : 'Titel'}</span>
        <input name="title" defaultValue={entry?.title} maxLength={AUDIO_TITLE_LIMIT} required={!optionalTitle} />
      </label>
      <label>
        <span>Anbieter oder Stimme</span>
        <input name="author" defaultValue={entry?.author} maxLength={AUDIO_AUTHOR_LIMIT} />
      </label>
      <label>
        <span>Kurzbeschreibung</span>
        <textarea name="description" rows={2} defaultValue={entry?.description} maxLength={AUDIO_DESCRIPTION_LIMIT} />
      </label>
      <label>
        <span>Kategorie</span>
        <select name="category" defaultValue={entry?.category_id ?? ''}>
          <option value="">Ohne Kategorie</option>
          {categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}
        </select>
      </label>
    </>
  );
}
