'use client';

import { useActionState, useRef, useState } from 'react';
import Link from 'next/link';
import MediaPicker from '../../../components/MediaPicker';
import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges';
import { emailPlaceholderRenderer, placeholderFields, placeholdersForSegment, type EmailPlaceholder, type PlaceholderField } from '../../../lib/email-placeholders';
import { emailFonts, emailReleaseIssues, safeEmailPreviewImage, segments, type EmailDraft, type EmailSegment } from '../../../lib/email-template';
import styles from '../../mitglieder/members.module.css';
import editorStyles from './email.module.css';
import { saveEmailDraft } from './actions';

export default function TemplateEditor({ id, revision, initial, initialSegment, placeholders }: {
  id: string | null; revision: number | null; initial: EmailDraft; initialSegment: EmailSegment;
  placeholders: EmailPlaceholder[] | null;
}) {
  const [draft, setDraft] = useState(initial);
  const [segment, setSegment] = useState(initialSegment);
  const [target, setTarget] = useState<PlaceholderField>('body');
  const [mobile, setMobile] = useState(false);
  const fields = useRef<Partial<Record<PlaceholderField, HTMLInputElement | HTMLTextAreaElement | null>>>({});
  const [error, action, pending] = useActionState(saveEmailDraft.bind(null, id, revision), '');
  useUnsavedChanges({ hasChanges: JSON.stringify(draft) !== JSON.stringify(initial) || segment !== initialSegment, saving: pending });
  const available = placeholdersForSegment(placeholders ?? [], segment);

  function update<Key extends keyof EmailDraft>(field: Key, value: EmailDraft[Key]) {
    setDraft(current => ({ ...current, [field]: value }));
  }

  function fieldRef(field: PlaceholderField) {
    return (element: HTMLInputElement | HTMLTextAreaElement | null) => { fields.current[field] = element; };
  }

  function insertPlaceholder(key: string) {
    if (!available.some(item => item.key === key)) return;
    const field = fields.current[target];
    const start = field?.selectionStart ?? draft[target].length;
    const end = field?.selectionEnd ?? start;
    const token = `{{${key}}}`;
    const value = draft[target].slice(0, start) + token + draft[target].slice(end);
    if (value.length > placeholderFields[target].limit) return;
    update(target, value);
    requestAnimationFrame(() => {
      const details = field?.closest('details');
      if (details) details.open = true;
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const issues = placeholders ? emailReleaseIssues(draft, placeholders, segment) : [];
  const render = emailPlaceholderRenderer(placeholders ?? [], segment, 'preview');
  const previewButton = render(draft.buttonLabel);
  const previewButtonLink = render(draft.buttonUrl);
  const previewImage = safeEmailPreviewImage(draft.imageUrl);
  const font = draft.font === 'georgia' ? 'Georgia, serif' : draft.font === 'system' ? 'system-ui, sans-serif' : 'inherit';

  return (
    <>
      <section className={styles.profile}>
        <form action={action} className={editorStyles.form}>
          <fieldset className={editorStyles.fields} disabled={pending}>
            {id === null && <div className={editorStyles.columns}>
              <label>Bereich<select name="segment" value={segment} onChange={event => setSegment(event.target.value as EmailSegment)}>
                {Object.entries(segments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
              <label>Art<select name="purpose" defaultValue="transactional"><option value="transactional">Transaktional</option><option value="marketing">Marketing</option></select></label>
            </div>}
            <label>Name der Vorlage<input name="title" required maxLength={120} value={draft.title} onChange={event => update('title', event.target.value)} /></label>
            <label>Betreff<input ref={fieldRef('subject')} name="subject" maxLength={180} value={draft.subject} onChange={event => update('subject', event.target.value)} /></label>
            <label>Vorschautext<input ref={fieldRef('preheader')} name="preheader" maxLength={220} value={draft.preheader} onChange={event => update('preheader', event.target.value)} /></label>
            <div className={editorStyles.columns}>
              <label>Absendername<input name="senderName" maxLength={120} value={draft.senderName} onChange={event => update('senderName', event.target.value)} /></label>
              <label>Antwortadresse<input type="email" name="replyTo" maxLength={254} value={draft.replyTo} onChange={event => update('replyTo', event.target.value)} /></label>
            </div>
            <div className={editorStyles.columns}>
              <label>Zielfeld für Platzhalter<select value={target} onChange={event => setTarget(event.target.value as PlaceholderField)}>
                {Object.entries(placeholderFields).map(([key, field]) => <option key={key} value={key}>{field.label}</option>)}
              </select></label>
              <label>{target === 'body' ? 'Platzhalter im E-Mail-Text einfügen' : 'Platzhalter einfügen'}
                <select value="" disabled={!available.length} onChange={event => insertPlaceholder(event.target.value)}>
                  <option value="">Platzhalter auswählen</option>
                  {available.map(item => <option key={item.key} value={item.key}>{item.label} {`{{${item.key}}}`}</option>)}
                </select>
              </label>
            </div>
            <Link href="/admin/e-mail/platzhalter">Platzhalter verwalten</Link>
            {!placeholders && <p role="alert">Die Platzhalter konnten gerade nicht geladen werden. Der Vorlagenentwurf kann weiterhin gespeichert werden.</p>}
            <label><span id="email-body-label">E-Mail-Text</span>
              <textarea aria-labelledby="email-body-label" ref={fieldRef('body')} name="body" rows={13} maxLength={16000} value={draft.body} onChange={event => update('body', event.target.value)} />
            </label>
            <details>
              <summary>Gestaltung und Button</summary>
              <div className={editorStyles.fields}>
                <label>Buttonbeschriftung<input ref={fieldRef('buttonLabel')} name="buttonLabel" maxLength={80} value={draft.buttonLabel} onChange={event => update('buttonLabel', event.target.value)} /></label>
                <label>Buttonlink<input ref={fieldRef('buttonUrl')} name="buttonUrl" maxLength={2048} value={draft.buttonUrl} onChange={event => update('buttonUrl', event.target.value)} /></label>
                <div className={editorStyles.columns}>
                  <label>Schrift<select name="font" value={draft.font} onChange={event => update('font', event.target.value)}>
                    {Object.entries(emailFonts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select></label>
                  <label>Akzentfarbe<input type="color" name="accent" value={draft.accent} onChange={event => update('accent', event.target.value)} /></label>
                </div>
                <label className={editorStyles.checkbox}><input type="checkbox" name="showLogo" checked={draft.showLogo} onChange={event => update('showLogo', event.target.checked)} /> Runa-Natura-Logo anzeigen</label>
                <MediaPicker value={draft.imageUrl} onChange={value => update('imageUrl', value)} disabled={pending} />
                <input type="hidden" name="imageUrl" value={draft.imageUrl} />
              </div>
            </details>
            {error && <p role="alert">{error}</p>}
            <button type="submit" className={styles.primary}>{pending ? 'Wird gespeichert …' : 'Entwurf speichern'}</button>
          </fieldset>
        </form>
      </section>
      <section className={styles.profile} aria-labelledby="email-preview-heading">
        <h2 id="email-preview-heading">Vorschau mit Beispieldaten</h2>
        <div className={styles.materialActions}>
          <button type="button" className={!mobile ? styles.primary : styles.secondary} aria-pressed={!mobile} onClick={() => setMobile(false)}>Desktop</button>
          <button type="button" className={mobile ? styles.primary : styles.secondary} aria-pressed={mobile} onClick={() => setMobile(true)}>Smartphone</button>
        </div>
        {issues.length > 0 && <ul aria-label="Hinweise zur Freigabe">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
        <article className={editorStyles.preview} data-mobile={mobile} style={{ borderTopColor: draft.accent, fontFamily: font }}>
          {draft.showLogo && <img className={editorStyles.logo} src="/images/logo.png" alt="Runa Natura – Zurück zu dir." />}
          {previewImage && <img className={editorStyles.cover} src={previewImage} alt="" />}
          <h3>{render(draft.subject).text || 'Ohne Betreff'}</h3>
          {draft.preheader && <p><small>{render(draft.preheader).text}</small></p>}
          <p className={styles.materialText}>{render(draft.body).text}</p>
          {previewButton.text && !previewButton.omitted && !previewButtonLink.omitted &&
            <span className={editorStyles.previewButton} style={{ backgroundColor: draft.accent }}>{previewButton.text}</span>}
        </article>
      </section>
    </>
  );
}
