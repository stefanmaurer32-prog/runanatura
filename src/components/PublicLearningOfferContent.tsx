import type { PublicLearningOffer } from '../lib/public-learning-offers';
import CoursePresentation from './CoursePresentation';
import CourseOfferDetails from './CourseOfferDetails';
import CourseLessonSample from './CourseLessonSample';

export default function PublicLearningOfferContent({ offer, heading: Heading = 'h1' }: {
  offer: PublicLearningOffer;
  heading?: 'h1' | 'h3';
}) {
  const sectionHeading = Heading === 'h1' ? 'h2' : 'h4';
  return <>
    <Heading>{offer.title}</Heading>
    {offer.is_workbook && <p>Digitales Arbeitsbuch</p>}
    {offer.summary && <p>{offer.summary}</p>}
    <CoursePresentation details={offer.details} />
    <CourseOfferDetails details={offer.details} heading={sectionHeading} />
    <CourseLessonSample details={offer.details} heading={sectionHeading} />
  </>;
}
