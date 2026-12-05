import { useId } from 'react';
import CourseQuizQuestion from '../../../components/CourseQuizQuestion';
import { courseQuizLimits, duplicateCourseQuizOptions, readCourseQuiz, type CourseQuiz } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

export default function QuizBlockEditor({ question, quiz, onChange }: { question: string; quiz: CourseQuiz; onChange: (quiz: CourseQuiz) => void }) {
  const { options, correctIndices, explanation } = quiz;
  const duplicateHintId = useId();
  const duplicates = duplicateCourseQuizOptions(options);
  const testQuestion = question.trim();
  const testQuiz = testQuestion ? readCourseQuiz(quiz) : null;

  function moveOption(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const nextOptions = options.slice();
    nextOptions[index] = options[target];
    nextOptions[target] = options[index];
    const nextCorrectIndices = correctIndices.map(position => {
      if (position === index) return target;
      if (position === target) return index;
      return position;
    });
    onChange({ ...quiz, options: nextOptions, correctIndices: nextCorrectIndices });
  }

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
    {duplicates.size > 0 && <p id={duplicateHintId} className={styles.notice} role="status">
      Prüfe die doppelten Antworten {Array.from(duplicates, index => index + 1).sort((a, b) => a - b).join(', ')}.
    </p>}
    {options.map((option, index) => <div key={index}>
      <label>Antwort {index + 1}
        <input required maxLength={courseQuizLimits.option} value={option}
          ref={input => {
            if (!input) return;
            const message = duplicates.has(index) ? 'Diese Antwort ist doppelt. Formuliere sie anders.'
              : option.length > 0 && !option.trim() ? 'Gib eine Antwort ein.' : '';
            input.setCustomValidity(message);
          }}
          aria-invalid={duplicates.has(index) || (option.length > 0 && !option.trim()) || undefined}
          aria-describedby={duplicates.has(index) ? duplicateHintId : undefined}
          onChange={event => onChange({ ...quiz, options: options.map((current, position) =>
            position === index ? event.target.value : current) })} />
      </label>
      <label>
        <input type="checkbox" checked={correctIndices.includes(index)}
          ref={input => {
            if (index === 0) input?.setCustomValidity(correctIndices.length ? '' : 'Markiere mindestens eine richtige Antwort.');
          }}
          onChange={event => onChange({
            ...quiz,
            correctIndices: event.target.checked
              ? [...correctIndices, index]
              : correctIndices.filter(position => position !== index)
          })} />
        Antwort {index + 1} ist richtig
      </label>
      <div className={styles.materialActions}>
        <button type="button" className={styles.secondary} disabled={index === 0}
          onClick={() => moveOption(index, -1)} aria-label={`Antwort ${index + 1} nach oben verschieben`}>Nach oben</button>
        <button type="button" className={styles.secondary} disabled={index === options.length - 1}
          onClick={() => moveOption(index, 1)} aria-label={`Antwort ${index + 1} nach unten verschieben`}>Nach unten</button>
        <button type="button" className={styles.secondary} disabled={options.length <= courseQuizLimits.minOptions}
          onClick={() => removeOption(index)} aria-label={`Antwort ${index + 1} entfernen`}>Entfernen</button>
      </div>
    </div>)}
    <div>
      <button type="button" className={styles.secondary} disabled={options.length >= courseQuizLimits.maxOptions}
        onClick={() => onChange({ ...quiz, options: [...options, ''] })}>Antwort hinzufügen</button>
    </div>
    <label>Erklärung zur Lösung (freiwillig)
      <textarea rows={3} maxLength={courseQuizLimits.explanation} value={explanation}
        onChange={event => onChange({ ...quiz, explanation: event.target.value })} />
    </label>
    {testQuiz && (
      <details className={styles.savedPreview}>
        <summary>Aktuelle Frage ausprobieren</summary>
        <CourseQuizQuestion key={JSON.stringify([testQuestion, testQuiz])}
          question={testQuestion} options={testQuiz.options} correctIndices={testQuiz.correctIndices}
          explanation={testQuiz.explanation} />
      </details>
    )}
  </fieldset>;
}
