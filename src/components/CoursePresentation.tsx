import type { CourseDetails } from '../lib/course-details';
import { courseMediaUrl } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';

export default function CoursePresentation({ details, coverOnly = false }: {
  details: CourseDetails;
  coverOnly?: boolean;
}) {
  const { coverImage, audience, prerequisites, introVideo } = details;
  return (
    <>
      {coverImage && <img className={styles.courseCover} src={coverImage} alt="" loading="lazy" />}
      {!coverOnly && (audience || prerequisites) && (
        <dl className={styles.courseFacts}>
          {audience && <div><dt>Zielgruppe</dt><dd>{audience}</dd></div>}
          {prerequisites && <div><dt>Voraussetzungen</dt><dd>{prerequisites}</dd></div>}
        </dl>
      )}
      {!coverOnly && introVideo && (
        courseMediaUrl(introVideo, 'video')
          ? <video className={styles.courseIntroVideo} aria-label="Einführungsvideo" controls playsInline preload="none" src={introVideo} />
          : <p><a href={introVideo} rel="noreferrer">Einführungsvideo öffnen</a></p>
      )}
    </>
  );
}
