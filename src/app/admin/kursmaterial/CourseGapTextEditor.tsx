import { courseGapLimits, type CourseGapText } from '../../../lib/course-gap-text';
import styles from '../../mitglieder/members.module.css';

export default function CourseGapTextEditor({ content, onChange }: {
  content: CourseGapText;
  onChange: (content: CourseGapText) => void;
}) {
  const { gaps, tail } = content;
  const needsText = !tail.trim() && !gaps.some(gap => gap.before.trim());
  const textTooLong = `Ein Textabschnitt darf höchstens ${courseGapLimits.text} Zeichen enthalten.`;

  function update(index: number, field: 'before' | 'answer', value: string) {
    onChange({ ...content, gaps: gaps.map((gap, position) => position === index ? { ...gap, [field]: value } : gap) });
  }

  function remove(index: number) {
    const next = gaps.filter((_, position) => position !== index);
    const join = (following: string) => [gaps[index].before.trimEnd(), following.trimStart()].filter(Boolean).join(' ');
    if (next[index]) {
      next[index] = { ...next[index], before: join(next[index].before) };
      onChange({ gaps: next, tail });
    } else onChange({ gaps: next, tail: join(tail) });
  }

  return <fieldset className={styles.courseOutlineEditor}>
    <legend>Text und Lösungen</legend>
    <p>Erfasse den Text abschnittsweise. Nach jedem Abschnitt folgt eine Lücke.</p>
    {gaps.map((gap, index) => <fieldset className={styles.courseMatchEditorRow} key={index}>
      <legend>Lücke {index + 1}</legend>
      <label>
        Text vor Lücke {index + 1}
        <textarea value={gap.before} maxLength={courseGapLimits.text} rows={2}
          ref={field => field?.setCustomValidity(gap.before.length > courseGapLimits.text ? textTooLong : '')}
          onChange={event => update(index, 'before', event.target.value)} />
      </label>
      <label>
        Lösung für Lücke {index + 1}
        <input value={gap.answer} maxLength={courseGapLimits.answer} required
          ref={field => field?.setCustomValidity(gap.answer.length > 0 && !gap.answer.trim() ? 'Gib eine Lösung ein.' : '')}
          onChange={event => update(index, 'answer', event.target.value)} />
      </label>
      <button type="button" className={styles.secondary} disabled={gaps.length === 1}
        aria-label={`Lücke ${index + 1} entfernen`} onClick={() => remove(index)}>Lücke entfernen</button>
    </fieldset>)}
    <label>
      Text nach der letzten Lücke
      <textarea value={tail} maxLength={courseGapLimits.text} rows={2}
        ref={field => field?.setCustomValidity(tail.length > courseGapLimits.text ? textTooLong
          : needsText ? 'Erfasse mindestens einen Textabschnitt.' : '')}
        onChange={event => onChange({ gaps, tail: event.target.value })} />
    </label>
    <button type="button" className={styles.secondary} disabled={gaps.length >= courseGapLimits.count}
      onClick={() => onChange({ gaps: [...gaps, { before: tail, answer: '' }], tail: '' })}>Lücke hinzufügen</button>
  </fieldset>;
}
