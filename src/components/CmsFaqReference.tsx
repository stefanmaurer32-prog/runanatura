import Link from 'next/link';
import { faqQuestionsForReference, publishedFaqQuestions } from '../lib/cms-faq-catalog';
import { getPublishedCmsSnapshot } from '../lib/published-cms-snapshot';
import { safeCmsUrl } from '../lib/safe-cms-url';
import CmsFaq from './CmsFaq';
import styles from './CmsFaq.module.css';

export default async function CmsFaqReference({ reference, heading }: {
  reference?: string | null;
  heading?: string;
}) {
  if (!reference) return null;
  const faq = await getPublishedCmsSnapshot('faq');
  const questions = faqQuestionsForReference(publishedFaqQuestions(faq?.sections), reference);
  if (!questions.length) return null;

  const items = questions.map(question => {
    const href = safeCmsUrl(question.button_url);
    return <CmsFaq key={question.id} question={question.title} answer={question.content}>
      {href && question.button_text && <Link className="btn" href={href}>{question.button_text}</Link>}
    </CmsFaq>;
  });

  return heading ? <section className={styles.group} aria-label={heading}>
    <h2>{heading}</h2>
    {items}
  </section> : items;
}
