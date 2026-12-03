'use client';

import { useEffect, useRef, useState } from 'react';

import styles from '../../members.module.css';
import { compassResults, questions, results, topics, type CompassTopic } from './questions';

export default function Compass() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Array<CompassTopic | undefined>>([]);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(0);
  const question = questions[step];

  useEffect(() => {
    if (previousStep.current !== step) stepTitle.current?.focus();
    previousStep.current = step;
  }, [step]);

  if (!question) {
    const matches = compassResults(answers);
    return (
      <section className={styles.view} aria-labelledby="compass-result">
        <h2 id="compass-result" ref={stepTitle} tabIndex={-1}>Dein Natur-Kompass</h2>
        {matches.length > 1 && <p>Diese Themen passen gleich gut zu deinen Antworten.</p>}
        <div className={styles.compassResults}>
          {matches.map(topic => {
            const result = results[topic];
            return (
              <article key={topic}>
                <h3>{result.title}</h3>
                <p>{result.description}</p>
                <h4>Dein Impuls für heute</h4>
                <p>{result.prompt}</p>
                <a href={result.href}>{result.link}</a>
              </article>
            );
          })}
        </div>
        <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} onClick={() => setStep(questions.length - 1)}>Antworten prüfen</button>
          <button type="button" className={styles.secondary} onClick={() => {
            setAnswers([]);
            setStep(0);
          }}>Neu beginnen</button>
        </div>
      </section>
    );
  }

  return (
    <form className={styles.view} onSubmit={event => {
      event.preventDefault();
      if (answers[step]) setStep(step + 1);
    }}>
      <label className={styles.compassProgress}>
        <span>Frage {step + 1} von {questions.length}</span>
        <progress value={step + 1} max={questions.length} />
      </label>
      <h2 id="compass-question" ref={stepTitle} tabIndex={-1}>{question.title}</h2>
      <fieldset className={styles.compassChoices} aria-labelledby="compass-question" key={step}>
        {topics.map(topic => (
          <label key={topic}>
            <input
              type="radio"
              name="compass-answer"
              value={topic}
              checked={answers[step] === topic}
              required
              onChange={() => setAnswers(current => {
                const updated = current.slice();
                updated[step] = topic;
                return updated;
              })}
            />
            {question.choices[topic]}
          </label>
        ))}
      </fieldset>
      <div className={styles.materialActions}>
        {step > 0 && <button type="button" className={styles.secondary} onClick={() => setStep(step - 1)}>Zurück</button>}
        <button type="submit" className={styles.primary} disabled={!answers[step]}>
          {step === questions.length - 1 ? 'Ergebnis anzeigen' : 'Weiter'}
        </button>
      </div>
    </form>
  );
}
