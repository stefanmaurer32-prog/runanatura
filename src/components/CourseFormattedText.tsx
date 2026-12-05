import { courseInlineText, courseTextGroups } from '../lib/course-formatted-text';
import styles from '../app/mitglieder/members.module.css';

function inline(text: string) {
  return courseInlineText(text).map((part, index) => {
    if (part.kind === 'strong') return <strong key={index}>{part.text}</strong>;
    if (part.kind === 'emphasis') return <em key={index}>{part.text}</em>;
    return part.text;
  });
}

export default function CourseFormattedText({ text }: { text: string }) {
  return <div className={styles.courseBlockList}>
    {courseTextGroups(text).map((group, index) => {
      if (group.kind === 'paragraph') return <p className={styles.materialText} key={index}>{inline(group.lines.join('\n'))}</p>;
      const List = group.kind === 'number' ? 'ol' : 'ul';
      return <List key={index} className={styles.materialText}>
        {group.lines.map((line, index) => <li key={index}>{inline(line)}</li>)}
      </List>;
    })}
  </div>;
}
