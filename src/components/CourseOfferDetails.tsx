import { readCourseOfferHighlights, type CourseDetails } from '../lib/course-details';
import styles from '../app/mitglieder/members.module.css';

export default function CourseOfferDetails({ details, heading: Heading = 'h2' }: {
  details: CourseDetails;
  heading?: 'h2' | 'h3' | 'h4';
}) {
  const highlights = readCourseOfferHighlights(details.offerHighlights ?? '');
  return <>
    {!!highlights?.length && <section className={styles.profile}>
      <Heading>Was du erhältst</Heading>
      <ul className={styles.courseOfferHighlights}>
        {highlights.map((highlight, index) => <li key={index}>{highlight}</li>)}
      </ul>
    </section>}
    {details.offerFlow?.trim() && <section className={styles.profile}>
      <Heading>So läuft es ab</Heading>
      <p className={styles.materialText}>{details.offerFlow}</p>
    </section>}
  </>;
}
