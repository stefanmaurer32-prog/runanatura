import { courseBlockKinds, courseChecklistItems, type CourseBlock } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';

export default function CourseBlocks({ blocks, heading: Heading = 'h3' }: {
  blocks?: CourseBlock[]; heading?: 'h3' | 'h4' | 'h5';
}) {
  if (!blocks?.length) return null;
  return <div className={styles.courseBlockList}>
    {blocks.map(block => {
      switch (block.kind) {
        case 'heading': return <Heading key={block.id}>{block.text}</Heading>;
        case 'quote': return <blockquote className={styles.courseQuote} key={block.id}>
          <p className={styles.materialText}>{block.text}</p>
        </blockquote>;
        case 'info':
        case 'reflection': return <div className={styles.courseCallout} key={block.id}>
          <p><strong>{courseBlockKinds[block.kind]}</strong></p>
          <p className={styles.materialText}>{block.text}</p>
        </div>;
        case 'checklist': return <ul className={styles.courseChecklist} key={block.id} aria-label="Checkliste">
          {courseChecklistItems(block.text).map((item, index) => <li key={index}>{item}</li>)}
        </ul>;
        case 'divider': return <hr className={styles.courseDivider} key={block.id} />;
        case 'image': return <img className={styles.courseBlockImage} key={block.id} src={block.url} alt={block.text} />;
        case 'link': return <p key={block.id}><a href={block.url} rel="noreferrer">{block.text}</a></p>;
        default: return <p className={styles.materialText} key={block.id}>{block.text}</p>;
      }
    })}
  </div>;
}
