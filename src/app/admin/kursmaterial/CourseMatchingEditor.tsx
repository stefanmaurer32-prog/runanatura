import { courseMatchingLimits, duplicateCourseQuizOptions, type CourseMatchPair } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

export default function CourseMatchingEditor({ pairs, onChange }: {
  pairs: CourseMatchPair[];
  onChange: (pairs: CourseMatchPair[]) => void;
}) {
  const duplicateTerms = duplicateCourseQuizOptions(pairs.map(pair => pair.term));
  const duplicateAnswers = duplicateCourseQuizOptions(pairs.map(pair => pair.answer));

  return <fieldset className={styles.courseOutlineEditor}>
    <legend>Begriffspaare</legend>
    <p>Erfasse zwei bis acht Paare. Jeder Begriff und jede Antwort darf einmal vorkommen.</p>
    {pairs.map((pair, index) => <fieldset className={styles.courseMatchEditorRow} key={index}>
      <legend>Paar {index + 1}</legend>
      {(['term', 'answer'] as const).map(field => {
        const duplicate = (field === 'term' ? duplicateTerms : duplicateAnswers).has(index);
        const label = field === 'term' ? 'Begriff' : 'Passende Antwort';
        const message = duplicate ? `${label} bereits verwendet.`
          : pair[field] && !pair[field].trim() ? `${label} fehlt.` : '';
        return <label key={field}>
          {label}
          <input required value={pair[field]} maxLength={courseMatchingLimits.label}
            ref={input => { input?.setCustomValidity(message); }}
            aria-invalid={Boolean(message) || undefined}
            onChange={event => onChange(pairs.map((current, position) =>
              position === index ? { ...current, [field]: event.target.value } : current))} />
          {message && <small>{message}</small>}
        </label>;
      })}
      <button type="button" className={styles.secondary} disabled={pairs.length <= courseMatchingLimits.minPairs}
        aria-label={`Paar ${index + 1} entfernen`}
        onClick={() => onChange(pairs.filter((_, position) => position !== index))}>Paar entfernen</button>
    </fieldset>)}
    <button type="button" className={styles.secondary} disabled={pairs.length >= courseMatchingLimits.maxPairs}
      onClick={() => onChange([...pairs, { term: '', answer: '' }])}>Paar hinzufügen</button>
  </fieldset>;
}
