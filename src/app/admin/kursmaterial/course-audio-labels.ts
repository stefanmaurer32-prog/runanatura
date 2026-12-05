import type { CourseAudioChoice } from '../../../lib/runa-audio';

export const courseAudioStatusLabels: Record<CourseAudioChoice['status'], string> = {
  visible: 'Veröffentlicht',
  draft: 'Entwurf',
  scheduled: 'Geplant'
};

export const courseAudioAccessLabels: Record<CourseAudioChoice['access'], string> = {
  member: 'Kostenlos für Mitglieder',
  purchase: 'Kostenpflichtiges Einzelangebot',
  package: 'Paketangebot'
};
