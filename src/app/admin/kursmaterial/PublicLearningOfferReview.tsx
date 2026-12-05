import type { MaterialContent } from '../../../lib/runa-courses';
import { publicLearningOfferDetails, publicLearningOfferPath } from '../../../lib/public-learning-offers';
import PublicLearningOfferContent from '../../../components/PublicLearningOfferContent';
import styles from '../../mitglieder/members.module.css';
import { setPublicLearningOffer } from './public-offer-actions';

export default function PublicLearningOfferReview({ slug, published, publishedAt, active }: {
  slug: string;
  published: MaterialContent;
  publishedAt: string;
  active: boolean | null;
}) {
  const offer = { title: published.title, summary: published.summary, is_workbook: published.workbook,
    details: publicLearningOfferDetails(published.details) };
  return <details className={styles.savedPreview} id="oeffentliches-angebot" open={active === true}>
    <summary>Öffentliches Angebot</summary>
    <p>Diese Vorschau zeigt, was Besucher mit dem Link sehen, einschliesslich der hinterlegten Lektionsprobe.</p>
    <div className={styles.card}><PublicLearningOfferContent offer={offer} heading="h3" /></div>
    {active === null ? <p role="alert">Die öffentliche Freigabe konnte gerade nicht geprüft werden.</p>
      : active ? <>
        <p><a href={publicLearningOfferPath(slug)} target="_blank" rel="noopener">Öffentliche Seite öffnen</a></p>
        <form action={setPublicLearningOffer.bind(null, slug, publishedAt, false)}>
          <button className={styles.secondary} type="submit">Öffentliches Angebot zurückziehen</button>
        </form>
      </> : <form action={setPublicLearningOffer.bind(null, slug, publishedAt, true)}>
        <label className={styles.memberConsent}>
          <input type="checkbox" name="approved" required />
          <span>Ich gebe die oben gezeigten Angaben für Besucher mit dem Link frei.</span>
        </label>
        <button className={styles.secondary} type="submit">Angebot öffentlich freigeben</button>
      </form>}
  </details>;
}
