import { courseBlockKinds, courseChecklistItems, courseScaleValues, courseShuffledOrder, courseSequenceSteps, readCourseMatching, type CourseBlock } from '../lib/course-curriculum';
import { meditationInLibraryHref } from '../lib/meditation-format';
import styles from '../app/mitglieder/members.module.css';
import CourseFormattedText from './CourseFormattedText';
import { sameWorkbookTableLayout, workbookTableRows, type WorkbookTableAnswer } from '../lib/workbook-table-answers';
import CourseWorksheetTable from './CourseWorksheetTable';
import CourseRatingScale from './CourseRatingScale';
import CourseQuizQuestion from './CourseQuizQuestion';
import CourseChecklist from './CourseChecklist';
import CourseSequence from './CourseSequence';
import CourseMatching from './CourseMatching';
import CourseGapText from './CourseGapText';
import { courseGapWorksheetText, readCourseGapText } from '../lib/course-gap-text';

export default function CourseBlocks({ blocks, heading: Heading = 'h3', audioTitles, audioLesson, checklistScope, goalHref, tableStorage, printTableAnswers, mode = 'lesson' }: {
  blocks?: CourseBlock[]; heading?: 'h3' | 'h4' | 'h5'; audioTitles?: Map<string, string>;
  audioLesson?: { slug: string; id: string }; checklistScope?: string; goalHref?: string;
  printTableAnswers?: WorkbookTableAnswer[];
  tableStorage?: { memberId: string; slug: string; lessonId: string; version: number; saved: WorkbookTableAnswer[] };
  mode?: 'lesson' | 'preview' | 'participant-preview' | 'print';
}) {
  if (!blocks?.length) return null;
  const checklistClass = mode === 'print' ? `${styles.courseChecklist} ${styles.workbookChecklist}` : styles.courseChecklist;
  return <div className={styles.courseBlockList}>
    {blocks.map(block => {
      switch (block.kind) {
        case 'paragraph': return block.format === 'formatted'
          ? <CourseFormattedText key={block.id} text={block.text} />
          : <p className={styles.materialText} key={block.id}>{block.text}</p>;
        case 'heading': return <Heading key={block.id}>{block.text}</Heading>;
        case 'quote': return <blockquote className={styles.courseQuote} key={block.id}>
          <p className={styles.materialText}>{block.text}</p>
        </blockquote>;
        case 'goal': return <div className={styles.courseCallout} key={block.id}>
          <p><strong>Persönliches Lernziel</strong></p>
          <p className={styles.materialText}>{block.text}</p>
          {mode === 'lesson' && goalHref && <p><a href={goalHref}>Eigenes Lernziel erfassen</a></p>}
          {mode === 'print' && <div className={styles.workbookLines} aria-hidden="true"><i /><i /><i /></div>}
        </div>;
        case 'info':
        case 'reflection': return <div className={styles.courseCallout} key={block.id}>
          <p><strong>{courseBlockKinds[block.kind]}</strong></p>
          <p className={styles.materialText}>{block.text}</p>
          {mode !== 'print' && block.kind === 'reflection' && block.example && (
            <details className={styles.savedPreview}>
              <summary>Beispielimpuls anzeigen</summary>
              <p className={styles.materialText}>{block.example}</p>
            </details>
          )}
          {mode === 'print' && block.kind === 'reflection' && (
            <>
              <p>Platz für deine Gedanken</p>
              <div className={styles.workbookLines} aria-hidden="true"><i /><i /><i /><i /></div>
            </>
          )}
        </div>;
        case 'checklist': {
          const items = courseChecklistItems(block.text);
          if (mode === 'lesson' || mode === 'participant-preview') return <CourseChecklist key={block.id} items={items}
            storageKey={checklistScope ? `runa-checklist:${checklistScope}:${block.id}` : undefined} />;
          return <ul className={checklistClass} key={block.id} aria-label="Checkliste">
            {items.map((item, index) => <li key={index}>{item}</li>)}
          </ul>;
        }
        case 'divider': return <hr className={styles.courseDivider} key={block.id} />;
        case 'image': return <img className={styles.courseBlockImage} key={block.id} src={block.url} alt={block.text} />;
        case 'scale': return block.scale && <div className={styles.courseCallout} key={block.id}>
          {mode === 'print' ? <>
            <p className={styles.materialText}><strong>{block.text}</strong></p>
            <p>1 · {block.scale.lowLabel} / {block.scale.steps} · {block.scale.highLabel}</p>
            <ul className={styles.courseScaleChoices}>
              {courseScaleValues(block.scale).map(value => <li key={value}>
                <span className={styles.courseScaleBox} aria-hidden="true" /> {value}
              </li>)}
            </ul>
          </> : <CourseRatingScale prompt={block.text} scale={block.scale} />}
        </div>;
        case 'table': {
          if (!block.table) return null;
          const printed = mode === 'print' && block.table.fillable
            ? printTableAnswers?.find(answer => answer.block_id === block.id)
            : undefined;
          const table = printed && sameWorkbookTableLayout(printed.layout, block.table)
            ? { ...block.table, rows: workbookTableRows(block.table, printed.entries) }
            : block.table;
          return <CourseWorksheetTable key={block.id} title={block.text} table={table}
            anchor={mode === 'lesson' && block.table.fillable ? `tabelle-${block.id}` : undefined}
            interactive={mode === 'lesson' || mode === 'participant-preview'} download={mode === 'lesson'}
            storage={tableStorage && { ...tableStorage, blockId: block.id,
              saved: tableStorage.saved.find(answer => answer.block_id === block.id) }} />;
        }
        case 'gallery': return <figure className={styles.courseGallery} key={block.id}>
          <figcaption className={styles.materialText}>{block.text}</figcaption>
          <ul>
            {(block.images ?? []).map(image => <li key={image.url}>
              <img src={image.url} alt={image.alt} className={styles.courseBlockImage} loading={mode === 'print' ? 'eager' : 'lazy'} />
            </li>)}
          </ul>
        </figure>;
        case 'video': return <div className={styles.courseCallout} key={block.id}>
          {mode === 'print' ? <p><a href={block.url} rel="noreferrer">{block.text} (Video)</a>
            <small className={styles.materialText}> · {block.url}</small></p> : <>
            <p>{block.text}</p>
            <video className={styles.courseIntroVideo} aria-label={block.text} controls playsInline preload="none" src={block.url} />
          </>}
          {block.transcript && (mode === 'print' ? <>
            <p><strong>Transkript</strong></p>
            <p className={styles.materialText}>{block.transcript}</p>
          </> : <details className={styles.savedPreview}>
            <summary>Transkript lesen</summary>
            <p className={styles.materialText}>{block.transcript}</p>
          </details>)}
        </div>;
        case 'document': return <p key={block.id}>
          <a href={block.url} rel="noreferrer">{block.text} (PDF)</a>
          {mode === 'print' && <small className={styles.materialText}> · {block.url}</small>}
        </p>;
        case 'link': return <p key={block.id}><a href={block.url} rel="noreferrer">{block.text}</a></p>;
        case 'sequence': {
          const steps = courseSequenceSteps(block.sequence);
          if (!steps) return null;
          const order = courseShuffledOrder(block.id, steps.length);
          if (mode !== 'print') return <CourseSequence key={JSON.stringify([block.id, steps])}
            prompt={block.text} steps={steps} initialOrder={order} />;
          return <section className={styles.courseCallout} key={block.id} aria-label="Reihenfolge">
            <p className={styles.materialText}><strong>{block.text}</strong></p>
            <p>Trage die Position jedes Schritts ein.</p>
            <ul className={styles.courseSequenceSteps}>
              {order.map(index => <li key={index}>___ &nbsp; {steps[index]}</li>)}
            </ul>
          </section>;
        }
        case 'gapText': {
          const content = readCourseGapText(block.gapText);
          if (!content || !block.text.trim()) return null;
          if (mode !== 'print') return <CourseGapText key={JSON.stringify([block.id, content])}
            prompt={block.text} content={content} />;
          return <section className={styles.courseCallout} key={block.id} aria-label="Lückentext">
            <p className={styles.materialText}><strong>{block.text}</strong></p>
            <p className={styles.materialText}>{courseGapWorksheetText(content).trim()}</p>
          </section>;
        }
        case 'matching': {
          const pairs = readCourseMatching(block.matching);
          if (!pairs || !block.text.trim()) return null;
          const order = courseShuffledOrder(block.id, pairs.length);
          if (mode !== 'print') return <CourseMatching key={JSON.stringify([block.id, pairs])}
            prompt={block.text} pairs={pairs} answerOrder={order} />;
          return <section className={styles.courseCallout} key={block.id} aria-label="Zuordnung">
            <p className={styles.materialText}><strong>{block.text}</strong></p>
            <p>Trage zu jedem Begriff die Nummer der passenden Antwort ein.</p>
            <ul className={styles.courseSequenceSteps}>
              {pairs.map((pair, index) => <li key={index}>___ &nbsp; {pair.term}</li>)}
            </ul>
            <p><strong>Antworten</strong></p>
            <ol className={styles.courseSequenceSteps}>
              {order.map(index => <li key={index}>{pairs[index].answer}</li>)}
            </ol>
          </section>;
        }
        case 'flashcard': return <div className={styles.courseCallout} key={block.id}>
          <p><strong>Lernkarte</strong></p>
          <p className={styles.materialText}>{block.text}</p>
          {mode === 'print' ? <div className={styles.workbookLines} aria-hidden="true"><i /><i /></div>
            : <details className={styles.savedPreview}>
              <summary>Rückseite aufdecken</summary>
              <p className={styles.materialText}>{block.back}</p>
            </details>}
        </div>;
        case 'quiz': {
          if (!block.quiz || !block.quiz.correctIndices.length) return null;
          const { options, correctIndices, explanation } = block.quiz;
          if (mode === 'lesson' || mode === 'participant-preview') return <CourseQuizQuestion key={block.id}
            question={block.text} options={options} correctIndices={correctIndices} explanation={explanation} />;
          return <div className={styles.courseCallout} key={block.id}>
            <p><strong>Selbstkontrollfrage</strong></p>
            <p className={styles.materialText}>{block.text}</p>
            {correctIndices.length > 1 && <p>Wähle alle richtigen Antworten aus.</p>}
            <ul className={checklistClass}>
              {options.map((option, index) => <li key={index}>{option}</li>)}
            </ul>
            {mode === 'preview' && <>
              <details className={styles.savedPreview}>
                <summary>Frage wie in der Lektion ausprobieren</summary>
                <CourseQuizQuestion question={block.text} options={options}
                  correctIndices={correctIndices} explanation={explanation} />
              </details>
              <details className={styles.savedPreview}>
                <summary>Lösung für die Redaktion anzeigen</summary>
                <ul>{correctIndices.map(index => <li key={index}>{options[index]}</li>)}</ul>
                {explanation && <p className={styles.materialText}>{explanation}</p>}
              </details>
            </>}
          </div>;
        }
        case 'audio': {
          const title = block.audioId && audioTitles?.get(block.audioId);
          if (mode === 'preview' || mode === 'participant-preview') return <div className={styles.courseCallout} key={block.id}>
            <p><strong>{title ?? 'Meditation derzeit nicht verfügbar'}</strong></p>
            {block.text && <p className={styles.materialText}>{block.text}</p>}
          </div>;
          if (!title || !block.audioId) return null;
          return <div className={styles.courseCallout} key={block.id}>
            <p><a href={meditationInLibraryHref(block.audioId, audioLesson)}>{title} · In der Audiothek öffnen</a></p>
            {block.text && <p className={styles.materialText}>{block.text}</p>}
          </div>;
        }
        default: return <p className={styles.materialText} key={block.id}>{block.text}</p>;
      }
    })}
  </div>;
}
