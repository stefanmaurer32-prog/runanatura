'use client';

import { useRef, useState, type DragEvent } from 'react';
import MediaPicker from '../../../components/MediaPicker';
import { courseWorksheetTemplates, createCourseWorksheet, type CourseWorksheetKey } from '../../../lib/course-worksheet-templates';
import { createTextSearch } from '../../../lib/search-text';
import { copyCourseBlock, copyCourseChapter, copyCourseLesson, courseBlockKinds, courseBlockLimit, courseBlockMaxLength, courseCurriculumByteLimit, courseCurriculumBytes, courseFlashcardBackLimit, courseLimits, courseMediaUrl, courseReflectionExampleLimit, courseScaleLabelLimit, courseSequenceLimits, courseVideoTranscriptLimit, createCourseQuiz, createCourseTable, transferCourseBlock, type CourseBlock, type CourseChapter, type CourseLesson } from '../../../lib/course-curriculum';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import CourseAudioSelector from './CourseAudioSelector';
import QuizBlockEditor from './QuizBlockEditor';
import CourseParagraphEditor from './CourseParagraphEditor';
import CourseGalleryEditor from './CourseGalleryEditor';
import CourseGapTextEditor from './CourseGapTextEditor';
import CourseMatchingEditor from './CourseMatchingEditor';
import CourseTableEditor from './CourseTableEditor';
import CourseLessonImport, { type CourseImportSummary } from './CourseLessonImport';
import { courseEditorAnchor } from './course-editor-anchors';

function move<T>(items: T[], index: number, direction: -1 | 1) {
  const result = [...items];
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}

type DragItem = { chapter: string; lesson?: string };
type CourseImport = { kind: 'chapter'; chapter: CourseChapter }
  | { kind: 'lesson'; targetId: string; lessons: CourseLesson[] };

function insertAt<T>(items: T[], value: T, index: number) {
  return [...items.slice(0,index),value,...items.slice(index)];
}

function insertionIndex(items: { id: string }[], beforeId: string) {
  const index = items.findIndex(item => item.id === beforeId);
  return index < 0 ? items.length : index;
}

function copyLessonForDraft(lesson: CourseLesson) {
  const suffix = ' (Kopie)';
  const title = (lesson.title.trim() || 'Unbenannte Lektion').slice(0, courseLimits.title - suffix.length).trimEnd();
  return copyCourseLesson(lesson, title + suffix);
}

function summarizeImport(chapters: CourseChapter[], imported: CourseImport | null): CourseImportSummary | null {
  if (!imported) return null;
  if (imported.kind === 'chapter') {
    const chapter = chapters.find(item => item.id === imported.chapter.id);
    return chapter ? {
      kind: 'chapter', id: chapter.id, count: 1,
      canUndo: chapter === imported.chapter || JSON.stringify(chapter) === JSON.stringify(imported.chapter)
    } : null;
  }

  const target = chapters.find(item => item.id === imported.targetId);
  if (!target || !imported.lessons.every(lesson => target.lessons.some(item => item.id === lesson.id))) return null;
  return {
    kind: 'lesson',
    id: imported.lessons[0].id,
    count: imported.lessons.length,
    canUndo: imported.lessons.every(lesson => {
      const current = target.lessons.find(item => item.id === lesson.id);
      return current === lesson || JSON.stringify(current) === JSON.stringify(lesson);
    })
  };
}

export default function CourseOutlineEditor({
  slug, chapters, onChange, audioChoices, workbook, saving
}: {
  slug: string;
  chapters: CourseChapter[];
  workbook: boolean;
  saving: boolean;
  onChange: (next: CourseChapter[]) => void;
  audioChoices: CourseAudioChoice[] | null;
}) {
  const dragged=useRef<DragItem|null>(null);
  const [outlineSearch, setOutlineSearch] = useState('');
  const [lastImport, setLastImport] = useState<CourseImport | null>(null);
  const chapterAnchor = (id: string) => courseEditorAnchor('chapter', id);
  const lessonAnchor = (id: string) => courseEditorAnchor('lesson', id);
  const blockAnchor = (id: string) => courseEditorAnchor('block', id);
  const total = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  const importSummary = summarizeImport(chapters, lastImport);

  const matches = createTextSearch(outlineSearch);
  const jumpChapters = chapters.map((chapter, index) => ({
    id: chapter.id,
    label: chapter.title || `Kapitel ${index + 1}`,
    chapterMatches: matches(chapter.title),
    lessons: chapter.lessons.map((lesson, index) => ({
      id: lesson.id,
      label: lesson.title || `Lektion ${index + 1}`,
      searchable: [chapter.title, lesson.title, lesson.text, lesson.exercise,
        ...(lesson.blocks ?? []).flatMap(block => [block.text, block.example, block.transcript, block.back, block.sequence, block.scale?.lowLabel, block.scale?.highLabel, ...(block.table?.columns ?? []), ...(block.table?.rows.flat() ?? []), ...(block.images ?? []).map(image => image.alt), ...(block.quiz?.options ?? []), ...(block.matching ?? []).flatMap(pair => [pair.term, pair.answer]), block.gapText?.tail, ...(block.gapText?.gaps ?? []).flatMap(gap => [gap.before, gap.answer])])].join(' ')
    })).filter(lesson => matches(lesson.searchable))
  })).filter(chapter => chapter.chapterMatches || chapter.lessons.length > 0);

  function jumpToOutline(id: string) {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }

  function changeChapter(id: string, update: Partial<CourseChapter>) {
    onChange(chapters.map(chapter => chapter.id === id ? { ...chapter, ...update } : chapter));
  }

  function changeLesson(chapter: CourseChapter, id: string, update: Partial<CourseLesson>) {
    changeChapter(chapter.id, { lessons: chapter.lessons.map(lesson => lesson.id === id ? { ...lesson, ...update } : lesson) });
  }

  function duplicateLesson(lesson: CourseLesson, target: CourseChapter, index = target.lessons.length) {
    if (total >= courseLimits.lessons || target.lessons.length >= courseLimits.lessonsPerChapter) return;
    const copy = copyLessonForDraft(lesson);
    changeChapter(target.id, { lessons: insertAt(target.lessons, copy, index) });
    return copy.id;
  }

  function importLessons(lessons: CourseLesson[], target: CourseChapter, beforeId: string) {
    if (lessons.length === 0 || total + lessons.length > courseLimits.lessons
      || target.lessons.length + lessons.length > courseLimits.lessonsPerChapter) {
      return { error: 'Im Zielentwurf ist kein Platz für alle ausgewählten Lektionen.' };
    }
    const copies = lessons.map(copyLessonForDraft);
    const index = insertionIndex(target.lessons, beforeId);
    const next = chapters.map(chapter => chapter.id === target.id ? {
      ...chapter, lessons: [...chapter.lessons.slice(0, index), ...copies, ...chapter.lessons.slice(index)]
    } : chapter);
    if (courseCurriculumBytes(JSON.stringify(next)) > courseCurriculumByteLimit) {
      return { error: 'Die Auswahl würde den Zielentwurf zu gross zum Speichern machen. Wähle weniger Lektionen oder kürze zuerst den Entwurf.' };
    }
    onChange(next);
    setLastImport({ kind: 'lesson', targetId: target.id, lessons: copies });
    return { ok: true } as const;
  }

  function importChapter(chapter: CourseChapter, beforeId: string) {
    if (chapters.length >= courseLimits.chapters || total + chapter.lessons.length > courseLimits.lessons) {
      return { error: 'Im Zielentwurf ist kein Platz für dieses Kapitel mit allen Lektionen.' };
    }
    const suffix = ' (Kopie)';
    const title = chapter.title.slice(0, courseLimits.title - suffix.length).trimEnd() + suffix;
    const copy = copyCourseChapter(chapter, title);
    const next = insertAt(chapters, copy, insertionIndex(chapters, beforeId));
    if (courseCurriculumBytes(JSON.stringify(next)) > courseCurriculumByteLimit) {
      return { error: 'Das Kapitel würde den Zielentwurf zu gross zum Speichern machen. Übernimm einzelne Lektionen oder kürze zuerst den Entwurf.' };
    }
    onChange(next);
    setLastImport({ kind: 'chapter', chapter: copy });
    return { ok: true } as const;
  }

  function undoImport() {
    if (saving || !lastImport || !importSummary?.canUndo) return false;
    if (lastImport.kind === 'chapter') {
      onChange(chapters.filter(chapter => chapter.id !== lastImport.chapter.id));
    } else {
      const ids = new Set(lastImport.lessons.map(lesson => lesson.id));
      onChange(chapters.map(chapter => chapter.id === lastImport.targetId
        ? { ...chapter, lessons: chapter.lessons.filter(lesson => !ids.has(lesson.id)) } : chapter));
    }
    setLastImport(null);
    return true;
  }

  function transferBlock(source: string, blockId: string, target: string, operation: 'copy' | 'move') {
    const result = transferCourseBlock(chapters, source, target, blockId, operation);
    if (!result) return;
    onChange(result.chapters);
    return result.blockId;
  }

  function startDrag(event: DragEvent, item: DragItem) {
    event.stopPropagation();
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('text/plain',item.lesson??item.chapter);
    dragged.current=item;
  }

  function allowDrop(event: DragEvent) {
    if (!dragged.current) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect='move';
  }

  function moveLesson(from: string, lessonId: string, to: string, before?: string) {
    const source=chapters.find(row=>row.id===from);
    const target=chapters.find(row=>row.id===to);
    const lesson=source?.lessons.find(row=>row.id===lessonId);
    if (!source || !target || !lesson || before===lessonId || (from!==to && target.lessons.length>=courseLimits.lessonsPerChapter)) return;
    const lessons=target.lessons.filter(row=>row.id!==lessonId);
    const index=before ? lessons.findIndex(row=>row.id===before) : -1;

    onChange(chapters.map(chapter=>chapter.id===to ? { ...chapter, lessons:insertAt(lessons,lesson,index<0?lessons.length:index) }
      : chapter.id===from ? { ...chapter, lessons:chapter.lessons.filter(row=>row.id!==lessonId) } : chapter));
  }

  function dropChapter(event: DragEvent, target: CourseChapter) {
    const drag=dragged.current;
    if (!drag) return;
    allowDrop(event);
    dragged.current=null;
    if (drag.lesson) {
      moveLesson(drag.chapter,drag.lesson,target.id);
      return;
    }
    if (drag.chapter===target.id) return;
    const source=chapters.find(row=>row.id===drag.chapter);
    const remaining=chapters.filter(row=>row.id!==drag.chapter);
    const index=remaining.findIndex(row=>row.id===target.id);
    if (source && index>=0) onChange(insertAt(remaining,source,index));
  }

  return (
    <section className={styles.courseOutlineEditor} aria-label="Kursaufbau">
      <h3>Kapitel und Lektionen</h3>
      <CourseLessonImport slug={slug} targets={chapters} saving={saving}
        onImportLessons={importLessons}
        onImportChapter={importChapter}
        imported={importSummary} onUndo={undoImport}
        onJump={(kind, id) => jumpToOutline(kind === 'chapter' ? chapterAnchor(id) : lessonAnchor(id))} />
      {chapters.length > 0 && (
        <>
          <label>
            <span>Kapitel oder Lektion suchen</span>
            <input type="search" value={outlineSearch} onChange={event => setOutlineSearch(event.target.value)}
              onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                const targets = jumpChapters.flatMap(chapter => [
                  ...(chapter.chapterMatches ? [chapterAnchor(chapter.id)] : []),
                  ...chapter.lessons.map(lesson => lessonAnchor(lesson.id))
                ]);
                if (targets.length === 1) jumpToOutline(targets[0]);
              }} />
          </label>
          <label>
            <span>Zu Kapitel oder Lektion springen</span>
            <select value="" disabled={!jumpChapters.length} onChange={event => jumpToOutline(event.target.value)}>
              <option value="">Kapitel oder Lektion auswählen</option>
              {jumpChapters.map(chapter => (
                <optgroup key={chapter.id} label={chapter.label}>
                  {chapter.chapterMatches && <option value={chapterAnchor(chapter.id)}>Kapitel bearbeiten</option>}
                  {chapter.lessons.map(lesson => (
                    <option key={lesson.id} value={lessonAnchor(lesson.id)}>{lesson.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div role="status">{!jumpChapters.length && 'Keine Kapitel oder Lektionen gefunden.'}</div>
        </>
      )}
      {chapters.map((chapter, index) => (
        <fieldset className={styles.courseOutlineEditor} key={chapter.id} id={chapterAnchor(chapter.id)} tabIndex={-1}
          onDragOver={allowDrop} onDrop={event=>dropChapter(event,chapter)}>
          <legend>Kapitel {index + 1}</legend>
          <span className={styles.courseDrag} aria-hidden="true" draggable
            onDragStart={event=>startDrag(event,{chapter:chapter.id})} onDragEnd={()=>{dragged.current=null;}}>⠿ Kapitel ziehen</span>
          <label>
            <span>Kapiteltitel</span>
            <input value={chapter.title} onChange={event => changeChapter(chapter.id, { title: event.target.value })} required maxLength={courseLimits.title} />
          </label>
          <div className={styles.materialActions}>
            <button className={styles.secondary} type="button" disabled={index === 0} onClick={() => onChange(move(chapters, index, -1))}>Kapitel nach oben</button>
            <button className={styles.secondary} type="button" disabled={index === chapters.length - 1} onClick={() => onChange(move(chapters, index, 1))}>Kapitel nach unten</button>
            <button className={styles.secondary} type="button"
              disabled={chapters.length>=courseLimits.chapters || total+chapter.lessons.length>courseLimits.lessons}
              onClick={() => onChange(insertAt(chapters,
                copyCourseChapter(chapter, chapter.title.slice(0, courseLimits.title - 8).trimEnd() + ' (Kopie)'),
                index + 1))}>Kapitel duplizieren</button>
            <button className={styles.secondary} type="button" onClick={() => {
              if (window.confirm('Dieses Kapitel mit seinen Lektionen aus dem Entwurf entfernen?')) onChange(chapters.filter(row => row.id !== chapter.id));
            }}>Kapitel entfernen</button>
          </div>
          {chapter.lessons.map((lesson, lessonIndex) => (
            <fieldset className={styles.courseOutlineEditor} key={lesson.id} id={lessonAnchor(lesson.id)} tabIndex={-1}
              onDragOver={event=>{if(dragged.current?.lesson)allowDrop(event);}} onDrop={event=>{
                const drag=dragged.current;
                if (!drag?.lesson) return;
                allowDrop(event);
                moveLesson(drag.chapter,drag.lesson,chapter.id,lesson.id);
                dragged.current=null;
              }}>
              <legend>Lektion {lessonIndex + 1}</legend>
              <span className={styles.courseDrag} aria-hidden="true" draggable
                onDragStart={event=>startDrag(event,{chapter:chapter.id,lesson:lesson.id})} onDragEnd={()=>{dragged.current=null;}}>⠿ Lektion ziehen</span>
              <label>
                <span>Lektionstitel</span>
                <input value={lesson.title} onChange={event => changeLesson(chapter, lesson.id, { title: event.target.value })} required maxLength={courseLimits.title} />
              </label>
              <label>
                <span>Lernzeit in Minuten</span>
                <input type="number" min={1} max={600} value={lesson.minutes ?? ''} onChange={event => changeLesson(chapter, lesson.id, { minutes: event.target.value ? Number(event.target.value) : null })} />
              </label>
              <label>
                <span>Lerninhalt</span>
                <textarea value={lesson.text} onChange={event => changeLesson(chapter, lesson.id, { text: event.target.value })}
                  required={!lesson.blocks?.some(block => block.kind !== 'divider')} rows={5} maxLength={courseLimits.text} />
              </label>
              <LessonBlocksEditor blocks={lesson.blocks ?? []} audioChoices={audioChoices} workbook={workbook}
                targetChapters={chapters.map(row => ({
                  ...row, lessons: row.lessons.filter(target => target.id !== lesson.id)
                })).filter(row => row.lessons.length > 0)}
                onTransfer={(blockId, targetId, operation) => transferBlock(lesson.id, blockId, targetId, operation)}
                blockAnchor={blockAnchor}
                onJumpToBlock={id => jumpToOutline(blockAnchor(id))}
                onChange={blocks => changeLesson(chapter, lesson.id, { blocks })} />
              <label>
                <span>Praxisübung (optional)</span>
                <textarea value={lesson.exercise} onChange={event => changeLesson(chapter, lesson.id, { exercise: event.target.value })} rows={3} maxLength={courseLimits.exercise} />
              </label>
              <div className={styles.materialActions}>
                <button className={styles.secondary} type="button" disabled={lessonIndex === 0} onClick={() => changeChapter(chapter.id, { lessons: move(chapter.lessons, lessonIndex, -1) })}>Nach oben</button>
                <button className={styles.secondary} type="button" disabled={lessonIndex === chapter.lessons.length - 1} onClick={() => changeChapter(chapter.id, { lessons: move(chapter.lessons, lessonIndex, 1) })}>Nach unten</button>
                <button className={styles.secondary} type="button" disabled={total>=courseLimits.lessons || chapter.lessons.length>=courseLimits.lessonsPerChapter}
                  onClick={() => duplicateLesson(lesson, chapter, lessonIndex + 1)}>Lektion duplizieren</button>
                <button className={styles.secondary} type="button" onClick={() => {
                  if (window.confirm('Diese Lektion aus dem Entwurf entfernen?')) changeChapter(chapter.id, { lessons: chapter.lessons.filter(row => row.id !== lesson.id) });
                }}>Lektion entfernen</button>
              </div>
              {chapters.length>1 && <label>In anderes Kapitel verschieben
                <select value="" onChange={event=>moveLesson(chapter.id,lesson.id,event.target.value)}>
                  <option value="">Kapitel wählen</option>
                  {chapters.filter(row=>row.id!==chapter.id).map((row)=><option key={row.id} value={row.id}
                    disabled={row.lessons.length>=courseLimits.lessonsPerChapter}>{row.title||'Unbenanntes Kapitel'}</option>)}
                </select>
              </label>}
              {chapters.length > 1 && <LessonCopyTarget chapters={chapters} sourceId={chapter.id}
                atCourseLimit={total >= courseLimits.lessons}
                onCopy={target => duplicateLesson(lesson, target)} onJump={id => jumpToOutline(lessonAnchor(id))} />}
            </fieldset>
          ))}
          <button className={styles.secondary} type="button" disabled={total >= courseLimits.lessons || chapter.lessons.length >= courseLimits.lessonsPerChapter}
            onClick={() => changeChapter(chapter.id, { lessons: [...chapter.lessons, { id: crypto.randomUUID(), title: '', text: '', exercise: '', minutes: null }] })}>
            Lektion hinzufügen
          </button>
        </fieldset>
      ))}
      <button className={styles.secondary} type="button" disabled={chapters.length >= courseLimits.chapters}
        onClick={() => onChange([...chapters, { id: crypto.randomUUID(), title: '', lessons: [] }])}>
        Kapitel hinzufügen
      </button>
    </section>
  );
}

function LessonCopyTarget({ chapters, sourceId, atCourseLimit, onCopy, onJump }: {
  chapters: CourseChapter[];
  sourceId: string;
  atCourseLimit: boolean;
  onCopy: (target: CourseChapter) => string | undefined;
  onJump: (id: string) => void;
}) {
  const [targetId, setTargetId] = useState('');
  const [copiedId, setCopiedId] = useState<string | undefined>();
  const targets = chapters.map((chapter, index) => ({
    chapter,
    label: chapter.title.trim() ? `Kapitel ${index + 1} · ${chapter.title}` : `Kapitel ${index + 1}`,
    full: chapter.lessons.length >= courseLimits.lessonsPerChapter
  })).filter(target => target.chapter.id !== sourceId);
  const selected = targets.find(target => target.chapter.id === targetId && !target.full);
  const copyVisible = copiedId && chapters.some(chapter => chapter.lessons.some(lesson => lesson.id === copiedId));
  const available = !atCourseLimit && targets.some(target => !target.full);

  return <details className={styles.savedPreview}>
    <summary>In anderes Kapitel kopieren</summary>
    {available ? <>
      <label>
        Zielkapitel für die Kopie
        <select value={selected?.chapter.id ?? ''} onChange={event => setTargetId(event.target.value)}>
          <option value="">Kapitel wählen</option>
          {targets.map(({ chapter, label, full }) => <option key={chapter.id} value={chapter.id} disabled={full}>
            {label}{full ? ' (voll)' : ''}
          </option>)}
        </select>
      </label>
      <button className={styles.secondary} type="button" disabled={!selected} onClick={() => {
        if (!selected) return;
        const id = onCopy(selected.chapter);
        if (id) {
          setCopiedId(id);
          setTargetId('');
        }
      }}>Lektion ins Zielkapitel kopieren</button>
    </> : <p>{atCourseLimit ? 'Dieser Kurs hat bereits die maximale Anzahl Lektionen.' : 'Die anderen Kapitel sind voll.'}</p>}
    <div role="status">{copyVisible && 'Die Lektion wurde im Entwurf kopiert.'}</div>
    {copyVisible && <button className={styles.secondary} type="button" onClick={() => onJump(copiedId)}>Zur kopierten Lektion</button>}
  </details>;
}

function courseMediaTitle(item: { title?: string | null; name: string } | undefined) {
  return (item?.title?.trim() || item?.name || '').replace(/\.(?:pdf|mp4)$/i, '').trim()
    .slice(0, courseBlockMaxLength('document')).trimEnd();
}

function LessonBlocksEditor({ blocks, onChange, audioChoices, targetChapters, onTransfer, blockAnchor, onJumpToBlock, workbook }: {
  workbook: boolean;
  blockAnchor: (blockId: string) => string;
  onJumpToBlock: (blockId: string) => void;
  targetChapters: CourseChapter[];
  onTransfer: (blockId: string, targetId: string, operation: 'copy' | 'move') => string | undefined;
  blocks: CourseBlock[]; onChange: (blocks: CourseBlock[]) => void; audioChoices: CourseAudioChoice[] | null;
}) {
  const [kind, setKind] = useState<CourseBlock['kind']>('paragraph');
  const [worksheet, setWorksheet] = useState<CourseWorksheetKey | ''>('');
  const draggedBlock = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; edge: 'before' | 'after' } | null>(null);
  const linkedPdfs = new Set(blocks.flatMap(block => block.kind === 'document' && block.url ? [block.url] : []));
  const availableBlocks = courseBlockLimit - blocks.length;
  const worksheetBlockCount = worksheet ? courseWorksheetTemplates[worksheet].blocks.length : 0;
  const hasWorksheetSpace = worksheetBlockCount <= availableBlocks;
  const [destination, setDestination] = useState<{ blockId: string; lessonId: string } | null>(null);
  const [transfer, setTransfer] = useState<{ blockId: string; lessonTitle: string; operation: 'copy' | 'move' } | null>(null);
  const destinationLesson = targetChapters.flatMap(chapter => chapter.lessons).find(lesson => lesson.id === destination?.lessonId);
  const canTransfer = destinationLesson && (destinationLesson.blocks?.length ?? 0) < courseBlockLimit;
  const targetExists = transfer && targetChapters.some(chapter =>
    chapter.lessons.some(lesson => lesson.blocks?.some(block => block.id === transfer.blockId)));

  function blockDropEdge(event: DragEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
  }

  function allowBlockDrop(event: DragEvent<HTMLDivElement>, targetId: string) {
    if (!draggedBlock.current || draggedBlock.current === targetId) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const edge = blockDropEdge(event);
    setDropTarget(current => current?.id === targetId && current.edge === edge ? current : { id: targetId, edge });
  }

  function dropBlock(event: DragEvent<HTMLDivElement>, targetId: string) {
    const sourceId = draggedBlock.current;
    if (!sourceId) return;
    event.preventDefault();
    event.stopPropagation();
    draggedBlock.current = null;
    setDropTarget(null);
    if (sourceId === targetId) return;
    const sourceIndex = blocks.findIndex(block => block.id === sourceId);
    const targetIndex = blocks.findIndex(block => block.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const insertionIndex = targetIndex + (blockDropEdge(event) === 'after' ? 1 : 0) - (sourceIndex < targetIndex ? 1 : 0);
    if (insertionIndex !== sourceIndex) {
      onChange(insertAt(blocks.filter(block => block.id !== sourceId), blocks[sourceIndex], insertionIndex));
    }
  }

  function transferToSelectedLesson(operation: 'copy' | 'move') {
    if (!destination || !destinationLesson || !canTransfer) return;
    const blockId = onTransfer(destination.blockId, destinationLesson.id, operation);
    if (!blockId) return;
    setDestination(null);
    setTransfer({ blockId, lessonTitle: destinationLesson.title || 'Unbenannte Lektion', operation });
  }

  return (
    <fieldset className={styles.courseOutlineEditor}>
      <legend>Inhaltsblöcke</legend>
      <div role="status">
        {transfer && targetExists && `Block nach «${transfer.lessonTitle}» ${transfer.operation === 'copy' ? 'kopiert' : 'verschoben'}. Speichere den Entwurf, um die Änderung zu übernehmen.`}
      </div>
      {transfer && targetExists && (
        <button type="button" className={styles.secondary} onClick={() => onJumpToBlock(transfer.blockId)}>
          Zum Block in der Ziellektion springen
        </button>
      )}
      {blocks.map((block, index) => (
        <div className={styles.courseBlockEditor} key={block.id} id={blockAnchor(block.id)} tabIndex={-1}
          data-block-drop={dropTarget?.id === block.id ? dropTarget.edge : undefined}
          onDragOver={event => allowBlockDrop(event, block.id)}
          onDragLeave={event => {
            if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
            setDropTarget(current => current?.id === block.id ? null : current);
          }}
          onDrop={event => dropBlock(event, block.id)}>
          {blocks.length > 1 && <span className={styles.courseDrag} aria-hidden="true" draggable
            onDragStart={event => {
              event.stopPropagation();
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', block.id);
              draggedBlock.current = block.id;
            }}
            onDragEnd={() => {
              draggedBlock.current = null;
              setDropTarget(null);
            }}>⠿ Block ziehen</span>}
          {block.kind === 'paragraph' ? <CourseParagraphEditor block={block}
            onChange={updated => onChange(blocks.map(row => row.id === block.id ? updated : row))} />
            : block.kind === 'divider' ? <p>Trennlinie</p> : <label>
            <span>{block.kind === 'image' ? 'Bildbeschreibung' : block.kind === 'gallery' ? 'Galerietitel' : block.kind === 'link' ? 'Linktext'
              : block.kind === 'audio' ? 'Hinweis zur Meditation (freiwillig)'
              : block.kind === 'quiz' ? 'Frage zur Selbstkontrolle'
              : block.kind === 'flashcard' ? 'Vorderseite der Lernkarte'
              : block.kind === 'sequence' || block.kind === 'matching' || block.kind === 'gapText' ? 'Aufgabenstellung' : courseBlockKinds[block.kind]}</span>
            <textarea value={block.text} rows={block.kind === 'heading' ? 1 : 3} required={block.kind !== 'audio'}
              maxLength={courseBlockMaxLength(block.kind)} onChange={event =>
                onChange(blocks.map(row => row.id === block.id ? { ...row, text: event.target.value } : row))} />
          </label>}
          {block.kind === 'image' && <MediaPicker value={block.url ?? ''}
            onChange={url => onChange(blocks.map(row => row.id === block.id ? { ...row, url } : row))} />}
          {block.kind === 'scale' && block.scale && <fieldset className={styles.courseOutlineEditor}>
            <legend>Beschriftung der Bewertungsskala</legend>
            <label>Stufen
              <select value={block.scale.steps} onChange={event => onChange(blocks.map(row => row.id === block.id && row.scale
                ? { ...row, scale: { ...row.scale, steps: event.target.value === '10' ? 10 : 5 } }
                : row))}>
                <option value="5">1 bis 5</option>
                <option value="10">1 bis 10</option>
              </select>
            </label>
            {(['lowLabel', 'highLabel'] as const).map(field => <label key={field}>
              {field === 'lowLabel' ? 'Beschriftung für 1' : `Beschriftung für ${block.scale?.steps}`}
              <input required value={block.scale?.[field] ?? ''} maxLength={courseScaleLabelLimit}
                onChange={event => onChange(blocks.map(row => row.id === block.id && row.scale
                  ? { ...row, scale: { ...row.scale, [field]: event.target.value } }
                  : row))} />
            </label>)}
          </fieldset>}
          {block.kind === 'table' && block.table && <CourseTableEditor table={block.table}
            onChange={table => onChange(blocks.map(row => row.id === block.id ? { ...row, table } : row))} />}
          {block.kind === 'gallery' && <CourseGalleryEditor images={block.images ?? []}
            onChange={images => onChange(blocks.map(row => row.id === block.id ? { ...row, images } : row))} />}
          {(block.kind === 'document' || block.kind === 'video') && <>
            <MediaPicker kind={block.kind === 'video' ? 'video' : 'pdf'} value={block.url ?? ''} onChange={(url, item) => {
              const label = courseMediaTitle(item);
              onChange(blocks.map(row => row.id === block.id
                ? { ...row, url, text: row.text.trim() ? row.text : label }
                : row));
            }} />
            <label>{block.kind === 'video' ? 'Adresse des MP4-Videos' : 'Adresse des PDFs'}
              <input type="url" value={block.url ?? ''} maxLength={1400} required
                ref={input => {
                  if (!input) return;
                  input.setCustomValidity(block.url && !courseMediaUrl(block.url, block.kind === 'video' ? 'video' : 'pdf')
                    ? 'Verwende eine öffentliche Dateiadresse aus der Medienbibliothek.' : '');
                }}
                onChange={event => onChange(blocks.map(row =>
                  row.id === block.id ? { ...row, url: event.target.value.trim() } : row))} />
              <small>Die Datei ist über ihre Adresse öffentlich abrufbar.</small>
            </label>
          </>}
          {block.kind === 'video' && <label>Transkript (freiwillig)
            <textarea value={block.transcript ?? ''} rows={5} maxLength={courseVideoTranscriptLimit}
              onChange={event => onChange(blocks.map(row => row.id === block.id
                ? { ...row, transcript: event.target.value }
                : row))} />
            <small>Der Text erscheint beim Video sowie in Druckansicht und Textdownload.</small>
          </label>}
          {block.kind === 'link' && <label>Linkadresse
            <input value={block.url ?? ''} maxLength={1400} required onChange={event =>
              onChange(blocks.map(row => row.id === block.id ? { ...row, url: event.target.value } : row))} />
          </label>}
          {block.kind === 'audio' && <CourseAudioSelector choices={audioChoices} value={block.audioId ?? ''}
            onChange={audioId => onChange(blocks.map(row => row.id === block.id ? { ...row, audioId } : row))} />}
          {block.kind === 'reflection' && <label>Beispielimpuls (freiwillig)
            <textarea value={block.example ?? ''} maxLength={courseReflectionExampleLimit} rows={3}
              onChange={event => onChange(blocks.map(row =>
                row.id === block.id ? { ...row, example: event.target.value } : row))} />
          </label>}
          {block.kind === 'flashcard' && <label>Rückseite der Lernkarte
            <textarea required value={block.back ?? ''} rows={4} maxLength={courseFlashcardBackLimit}
              onChange={event => onChange(blocks.map(row => row.id === block.id
                ? { ...row, back: event.target.value }
                : row))} />
          </label>}
          {block.kind === 'sequence' && <label>Schritte in der richtigen Reihenfolge
            <textarea required value={block.sequence ?? ''} rows={5} maxLength={courseSequenceLimits.input}
              onChange={event => onChange(blocks.map(row => row.id === block.id
                ? { ...row, sequence: event.target.value }
                : row))} />
            <small>Zwei bis acht unterschiedliche Schritte, je einer pro Zeile (maximal {courseSequenceLimits.step} Zeichen pro Schritt).</small>
          </label>}
          {block.kind === 'gapText' && block.gapText && <CourseGapTextEditor content={block.gapText}
            onChange={gapText => onChange(blocks.map(row => row.id === block.id ? { ...row, gapText } : row))} />}
          {block.kind === 'matching' && block.matching && <CourseMatchingEditor pairs={block.matching}
            onChange={matching => onChange(blocks.map(row => row.id === block.id ? { ...row, matching } : row))} />}
          {block.kind === 'quiz' && block.quiz && <QuizBlockEditor question={block.text} quiz={block.quiz}
            onChange={quiz => onChange(blocks.map(row => row.id === block.id ? { ...row, quiz } : row))} />}
          {block.kind === 'checklist' && <small>Ein Punkt pro Zeile, maximal 20 Punkte.</small>}
          {targetChapters.length > 0 && (
            <div className={styles.materialActions}>
              <label>Ziellektion für diesen Block
                <select value={destination?.blockId === block.id ? destination.lessonId : ''} onChange={event => {
                  const lessonId = event.target.value;
                  setDestination(lessonId ? { blockId: block.id, lessonId } : null);
                }}>
                  <option value="">Ziellektion wählen</option>
                  {targetChapters.map(chapter => (
                    <optgroup key={chapter.id} label={chapter.title || 'Unbenanntes Kapitel'}>
                      {chapter.lessons.map(lesson => (
                        <option key={lesson.id} value={lesson.id} disabled={(lesson.blocks?.length ?? 0) >= courseBlockLimit}>
                          {lesson.title || 'Unbenannte Lektion'}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {destination?.blockId === block.id && <>
                <button type="button" className={styles.secondary} disabled={!canTransfer}
                  onClick={() => transferToSelectedLesson('copy')}>In Ziellektion kopieren</button>
                <button type="button" className={styles.secondary} disabled={!canTransfer}
                  onClick={() => transferToSelectedLesson('move')}>In Ziellektion verschieben</button>
              </>}
            </div>
          )}
          <div className={styles.materialActions}>
            <button type="button" className={styles.secondary} disabled={index === 0}
              onClick={() => onChange(move(blocks, index, -1))} aria-label={`${courseBlockKinds[block.kind]} nach oben`}>Nach oben</button>
            <button type="button" className={styles.secondary} disabled={index === blocks.length - 1}
              onClick={() => onChange(move(blocks, index, 1))} aria-label={`${courseBlockKinds[block.kind]} nach unten`}>Nach unten</button>
            <button type="button" className={styles.secondary} disabled={blocks.length >= courseBlockLimit}
              onClick={() => onChange(insertAt(blocks, copyCourseBlock(block), index + 1))}
              aria-label={`${courseBlockKinds[block.kind]} duplizieren`}>Duplizieren</button>
            <button type="button" className={styles.secondary}
              onClick={() => onChange(blocks.filter(row => row.id !== block.id))}
              aria-label={`${courseBlockKinds[block.kind]} entfernen`}>Entfernen</button>
          </div>
        </div>
      ))}
      <div className={styles.materialActions}>
        <label>Blocktyp
          <select value={kind} onChange={event => setKind(event.target.value as CourseBlock['kind'])}>
            {Object.entries(courseBlockKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="button" className={styles.secondary} disabled={blocks.length >= courseBlockLimit || (kind === 'audio' && !audioChoices?.length)}
          onClick={() => onChange([...blocks, { id: crypto.randomUUID(), kind, text: '',
            ...(kind === 'quiz' && { quiz: createCourseQuiz() }),
            ...(kind === 'gapText' && { gapText: { gaps: [{ before: '', answer: '' }], tail: '' } }),
            ...(kind === 'matching' && { matching: [{ term: '', answer: '' }, { term: '', answer: '' }] }),
            ...(kind === 'table' && { table: createCourseTable() }),
            ...(kind === 'scale' && { scale: { steps: 5, lowLabel: '', highLabel: '' } }) }])}>Block hinzufügen</button>
      </div>
      <MediaPicker kind="pdf" disabled={availableBlocks === 0} multiple={{
        limit: availableBlocks,
        excludedUrls: linkedPdfs,
        onApply: items => {
          const added = items.slice(0, availableBlocks).map((item): CourseBlock => ({
            id: crypto.randomUUID(), kind: 'document', url: item.url, text: courseMediaTitle(item) || 'PDF-Dokument'
          }));
          onChange([...blocks, ...added]);
        }
      }} />
      <div className={styles.materialActions}>
        <label>Arbeitsblatt-Vorlage
          <select value={worksheet} onChange={event => {
            const selected = event.target.value;
            setWorksheet(Object.hasOwn(courseWorksheetTemplates, selected) ? selected as CourseWorksheetKey : '');
          }}>
            <option value="">Vorlage auswählen</option>
            {Object.entries(courseWorksheetTemplates).map(([value, template]) =>
              <option value={value} key={value}>{template.title}</option>
            )}
          </select>
        </label>
        <button type="button" className={styles.secondary} disabled={!worksheet || !hasWorksheetSpace}
          onClick={() => {
            if (!worksheet || !hasWorksheetSpace) return;
            onChange([...blocks, ...createCourseWorksheet(worksheet, { fillable: workbook })]);
            setWorksheet('');
          }}>Arbeitsblatt-Vorlage einfügen</button>
      </div>
      {worksheet && !hasWorksheetSpace && <small>Für diese Vorlage brauchst du Platz für {worksheetBlockCount} Inhaltsblöcke.</small>}
      {kind === 'audio' && !audioChoices?.length && <p>{audioChoices === null ?
        'Die Audiothek konnte gerade nicht geladen werden.' : 'In der Audiothek sind noch keine Meditationen zur Auswahl vorhanden.'}</p>}
    </fieldset>
  );
}
