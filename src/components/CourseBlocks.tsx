import { courseBlockKinds, courseChecklistItems, type CourseBlock } from '../lib/course-curriculum';
import { meditationInLibraryHref } from '../lib/meditation-format';
import styles from '../app/mitglieder/members.module.css';
import CourseChecklist from './CourseChecklist';
import CourseQuizQuestion from './CourseQuizQuestion';

export default function CourseBlocks({ blocks, heading: Heading = 'h3', audioTitles, mode = 'lesson' }: {
  blocks?: CourseBlock[]; heading?: 'h3' | 'h4' | 'h5'; audioTitles?: Map<string, string>; mode?: 'lesson' | 'preview' | 'print';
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
        case 'checklist': {
          const items = courseChecklistItems(block.text);
          if (!items.length) return null;
          if (mode === 'lesson') return <CourseChecklist key={block.id} items={items} />;
          return <ul className={styles.courseWorksheetChecklist} key={block.id} aria-label="Checkliste">
            {items.map((item, index) => <li key={index}>
              <span aria-hidden="true" />
              <span>{item}</span>
            </li>)}
          </ul>;
        }
        case 'divider': return <hr className={styles.courseDivider} key={block.id} />;
        case 'image': return <img className={styles.courseBlockImage} key={block.id} src={block.url} alt={block.text} />;
        case 'link': return <p key={block.id}><a href={block.url} rel="noreferrer">{block.text}</a></p>;
        case 'quiz': {
          if (!block.quiz || !block.quiz.correctIndices.length) return null;
          const { options, correctIndices, explanation } = block.quiz;
          if (mode === 'lesson') return <CourseQuizQuestion key={block.id}
            question={block.text} options={options} correctIndices={correctIndices} explanation={explanation} />;
          return <div className={styles.courseCallout} key={block.id}>
            <p><strong>Selbstkontrollfrage</strong></p>
            <p className={styles.materialText}>{block.text}</p>
            {correctIndices.length > 1 && <p>Wähle alle richtigen Antworten aus.</p>}
            <ul className={styles.courseChecklist}>
              {options.map((option, index) => <li key={index}>{option}</li>)}
            </ul>
            {mode === 'preview' && <>
              <p><strong>Lösung</strong></p>
              <ul>{correctIndices.map(index => <li key={index}>{options[index]}</li>)}</ul>
              {explanation && <p className={styles.materialText}>{explanation}</p>}
            </>}
          </div>;
        }
        case 'audio': {
          const title = block.audioId && audioTitles?.get(block.audioId);
          if (mode === 'preview') return <div className={styles.courseCallout} key={block.id}>
            <p><strong>{title ?? 'Meditation derzeit nicht verfügbar'}</strong></p>
            {block.text && <p className={styles.materialText}>{block.text}</p>}
          </div>;
          if (!title || !block.audioId) return null;
          return <div className={styles.courseCallout} key={block.id}>
            <p><a href={meditationInLibraryHref(block.audioId)}>{title} · In der Audiothek öffnen</a></p>
            {block.text && <p className={styles.materialText}>{block.text}</p>}
          </div>;
        }
        default: return <p className={styles.materialText} key={block.id}>{block.text}</p>;
      }
    })}
  </div>;
}
