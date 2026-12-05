'use client';

import { useRef } from 'react';
import type { CourseBlock } from '../../../lib/course-curriculum';
import { courseBlockMaxLength } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

export default function CourseParagraphEditor({ block, onChange }: {
  block: CourseBlock;
  onChange: (next: CourseBlock) => void;
}) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const limit = courseBlockMaxLength('paragraph');

  function format(kind: 'bold' | 'italic' | 'bullet' | 'number') {
    const input = textarea.current;
    if (!input) return;
    let { selectionStart: start, selectionEnd: end } = input;
    const text = input.value;
    let replacement;
    if (kind === 'bullet' || kind === 'number') {
      start = start > 0 ? text.lastIndexOf('\n', start - 1) + 1 : 0;
      const lineEnd = text.indexOf('\n', end);
      end = lineEnd < 0 ? text.length : lineEnd;
      replacement = text.slice(start, end).split('\n').map((line, index) =>
        (kind === 'bullet' ? '- ' : `${index + 1}. `) + line.replace(/^\s*(?:[-•]|\d+\.)\s+/, '')
      ).join('\n');
    } else {
      const mark = kind === 'bold' ? '**' : '_';
      const selected = text.slice(start, end);
      if (!selected.trim() || /[\r\n]/.test(selected)) {
        input.focus();
        return;
      }
      replacement = mark + selected + mark;
    }
    const next = text.slice(0, start) + replacement + text.slice(end);
    if (next.length > limit) return;
    onChange({ ...block, text: next });
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start, start + replacement.length);
    });
  }

  return <>
    <label>Textabschnitt
      <textarea ref={textarea} rows={4} required maxLength={limit} value={block.text}
        onChange={event => onChange({ ...block, text: event.target.value })} />
    </label>
    <label className={styles.courseOpenFilter}>
      <input type="checkbox" checked={block.format === 'formatted'}
        onChange={event => onChange({ ...block, format: event.target.checked ? 'formatted' : undefined })} />
      Textformatierung verwenden
    </label>
    {block.format === 'formatted' && <>
      <small>Markiere Text für Fett oder Kursiv. Listen können auf mehrere Zeilen angewendet werden.</small>
      <div className={styles.materialActions}>
        <button type="button" className={styles.secondary} onClick={() => format('bold')}>Fett</button>
        <button type="button" className={styles.secondary} onClick={() => format('italic')}>Kursiv</button>
        <button type="button" className={styles.secondary} onClick={() => format('bullet')}>Aufzählung</button>
        <button type="button" className={styles.secondary} onClick={() => format('number')}>Nummerierte Liste</button>
      </div>
    </>}
  </>;
}
