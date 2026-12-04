import Link from 'next/link';
import { emailPreviewDateTime, type EmailRuleMessage } from '../../../lib/email-rule-preview';
import { offsetLabel, ruleEvents } from '../../../lib/email-schedule';
import styles from '../../mitglieder/members.module.css';
import EmailPreviewCard from './EmailPreviewCard';
import type { EmailTestContext } from '../../../lib/email-test-queue';
import { recordEmailTest } from './testwarteschlange/actions';

export default function EmailRulePreviewList({ messages, empty, testContext }: { messages: EmailRuleMessage[]; empty: string; testContext: EmailTestContext }) {
  if (messages.length === 0) return <p>{empty}</p>;
  return (
    <ul className={styles.materialCards}>
      {messages.map(({ rule, template, reason, dueAt, draft, content, issues, isReleased, pastDue }) => (
        <li key={rule.id} className={styles.card}>
          <h2>{rule.title}</h2>
          <p>{ruleEvents[rule.trigger_event].label} · {offsetLabel(rule.offset_amount, rule.offset_unit)}</p>
          {reason ? <p>{reason}</p> : dueAt && <p>Berechneter Zeitpunkt · {emailPreviewDateTime.format(new Date(dueAt))}{pastDue && ' · bereits verstrichen'}</p>}
          {template?.purpose === 'marketing' && <p>Marketing-Einwilligung ist in der Vorschau nicht geprüft.</p>}
          {template && !template.trashed_at
            ? <p><Link href={`/admin/e-mail/${template.id}`}>{draft?.title ?? template.draft.title}</Link> · {isReleased ? 'Freigegebene Fassung' : 'Vorlagenentwurf'}</p>
            : <p>{template?.trashed_at ? 'Die Vorlage liegt im Papierkorb.' : 'Die Vorlage ist nicht verfügbar.'}</p>}
          {issues.length > 0 && <ul aria-label="Hinweise zum Vorlageninhalt">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
          {draft && content && <details><summary>Nachricht ansehen</summary><EmailPreviewCard draft={draft} content={content} showButtonTarget /></details>}
          <form action={recordEmailTest.bind(null, testContext, rule.id)}>
            <button type="submit" className={styles.secondary}>Testeintrag speichern</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
