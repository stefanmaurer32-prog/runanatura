'use client';

import { useActionState, useState } from 'react';
import { allowsRuleDirection, emailScheduleTime, offsetUnits, ruleEvents, type OffsetUnit, type RuleEvent } from '../../../../lib/email-schedule';
import styles from '../../../mitglieder/members.module.css';
import formStyles from '../email.module.css';
import { removeEmailRule, saveEmailRule } from './actions';

export type RuleDraft = { id: string; title: string; revision: number; template_id: string; offer_id: string | null;
  trigger_event: RuleEvent; offset_amount: number; offset_unit: OffsetUnit };
export type RuleOption = { id: string; title: string };

export default function RuleForm({ existing, templates, offers }: {
  existing: RuleDraft | null; templates: RuleOption[]; offers: RuleOption[];
}) {
  const [event, setEvent] = useState<RuleEvent>(existing?.trigger_event ?? 'course_start');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [templateId, setTemplateId] = useState(existing?.template_id ?? '');
  const [offerId, setOfferId] = useState(existing?.offer_id ?? '');
  const [time, setTime] = useState('2027-06-12T09:30');
  const [direction, setDirection] = useState(Math.sign(existing?.offset_amount ?? -3));
  const [amount, setAmount] = useState(String(Math.abs(existing?.offset_amount ?? 3)));
  const [unit, setUnit] = useState<OffsetUnit>(existing?.offset_unit ?? 'days');
  const [error, save, saving] = useActionState(saveEmailRule.bind(null, existing?.id ?? null, existing?.revision ?? null), '');
  const config = ruleEvents[event];
  const signedAmount = direction === 0 ? '0' : amount && String(direction * Number(amount));
  const preview = signedAmount ? emailScheduleTime(time, Number(signedAmount), unit) : null;

  return (
    <section className={styles.profile}>
      <form action={save} className={formStyles.form}>
        <fieldset className={formStyles.fields} disabled={saving}>
          <label>Name der Regel<input name="title" value={title} onChange={change => setTitle(change.target.value)} required maxLength={100} /></label>
          <label>E-Mail-Vorlage<select name="templateId" value={templateId} onChange={change => setTemplateId(change.target.value)} required>
            <option value="">Vorlage auswählen</option>
            {templateId && !templates.some(item => item.id === templateId) && <option value={templateId} disabled>Vorlage im Papierkorb</option>}
            {templates.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <label>Auslöser<select name="event" value={event} onChange={change => {
            const next = change.target.value as RuleEvent;
            setEvent(next);
            if (!allowsRuleDirection(next, direction)) setDirection(0);
          }}>
            {Object.entries(ruleEvents).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
          </select></label>
          <p>Bedingung · {config.conditionLabel}</p>
          {config.scoped && <label>Angebot<select name="offer" value={offerId} onChange={change => setOfferId(change.target.value)}>
            <option value="">Alle passenden Angebote</option>
            {offers.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>}
          <label>Versandzeitpunkt<select name="direction" value={direction} onChange={change => setDirection(Number(change.target.value))}>
            {allowsRuleDirection(event, -1) && <option value={-1}>Vor dem Ereignis</option>}
            <option value={0}>Beim Ereignis</option>
            {allowsRuleDirection(event, 1) && <option value={1}>Nach dem Ereignis</option>}
          </select></label>
          {direction !== 0 && <div className={formStyles.columns}>
            <label>Zeitlicher Abstand
              <input name="amount" type="number" min={1} max={365} required value={amount} onChange={change => setAmount(change.target.value)} />
            </label>
            <label>Zeiteinheit<select name="unit" value={unit} onChange={change => setUnit(change.target.value as OffsetUnit)}>
              {Object.entries(offsetUnits).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select></label>
          </div>}
          {direction === 0 && <input type="hidden" name="unit" value={unit} />}
          <label>Beispiel für den Ereigniszeitpunkt (Schweizer Zeit)
            <input type="datetime-local" value={time} onChange={change => setTime(change.target.value)} />
          </label>
          <p className={styles.notice} role="status">{preview ? `Vorgesehene Uhrzeit · ${preview.replace('T', ' · ')}` : 'Für diese Angaben ist keine Vorschau verfügbar.'}</p>
          {error && <p role="alert">{error}</p>}
          <button className={styles.primary} disabled={saving}>{saving ? 'Wird gespeichert …' : 'Regelentwurf speichern'}</button>
        </fieldset>
      </form>
    </section>
  );
}

export function RemoveRule({ rule }: { rule: RuleDraft }) {
  const [error, action, pending] = useActionState(removeEmailRule.bind(null, rule.id, rule.revision), '');
  return <form action={action}>
    <button className={styles.secondary} disabled={pending}>Regelentwurf entfernen</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
