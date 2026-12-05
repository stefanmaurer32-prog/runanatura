import { courseQuizLimits, type CourseQuiz } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

export default function QuizBlockEditor({ quiz, onChange }: { quiz: CourseQuiz; onChange: (quiz: CourseQuiz) => void }) {
  const { options, correctIndices, explanation } = quiz;

  function removeOption(index: number) {
    onChange({
      ...quiz,
      options: options.filter((_, position) => position !== index),
      correctIndices: correctIndices.filter(position => position !== index)
        .map(position => position > index ? position - 1 : position)
    });
  }

  return <fieldset className={styles.courseOutlineEditor}>
    <legend>Antwortmöglichkeiten</legend>
    <small>Erfasse zwei bis sechs unterschiedliche Antworten und markiere alle richtigen Antworten.</small>
    {options.map((option, index) => <div key={index}>
      <label>Antwort {index + 1}
        <input required maxLength={courseQuizLimits.option} value={option}
          onChange={event => onChange({ ...quiz, options: options.map((current, position) =>
            position === index ? event.target.value : current) })} />
      </label>
      <label>
        <input type="checkbox" checked={correctIndices.includes(index)}
          onChange={event => onChange({
            ...quiz,
            correctIndices: event.target.checked
              ? [...correctIndices, index]
              : correctIndices.filter(position => position !== index)
          })} />
        Antwort {index + 1} ist richtig
      </label>
      <button type="button" className={styles.secondary} disabled={options.length <= courseQuizLimits.minOptions}
        onClick={() => removeOption(index)} aria-label={`Antwort ${index + 1} entfernen`}>Entfernen</button>
    </div>)}
    <div>
      <button type="button" className={styles.secondary} disabled={options.length >= courseQuizLimits.maxOptions}
        onClick={() => onChange({ ...quiz, options: [...options, ''] })}>Antwort hinzufügen</button>
    </div>
    {!correctIndices.length && <small>Markiere mindestens eine richtige Antwort.</small>}
    <label>Erklärung zur Lösung (freiwillig)
      <textarea rows={3} maxLength={courseQuizLimits.explanation} value={explanation}
        onChange={event => onChange({ ...quiz, explanation: event.target.value })} />
    </label>
  </fieldset>;
}
