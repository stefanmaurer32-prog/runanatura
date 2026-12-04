'use client';

import { useActionState, useRef, useState } from 'react';
import MediaPicker from '../../../components/MediaPicker';
import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges';
import { emailFonts, emailReleaseIssues, placeholders, renderEmailText, safeEmailPreviewImage, segments, type EmailDraft, type EmailPlaceholder } from '../../../lib/email-template';
import styles from '../../mitglieder/members.module.css';
import editorStyles from './email.module.css';
import { saveEmailDraft } from './actions';

export default function TemplateEditor({ id, revision, initial }: { id: string | null; revision: number | null; initial: EmailDraft }) {
  const [draft, setDraft] = useState(initial);
  const [mobile, setMobile] = useState(false);
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const [error, action, pending] = useActionState(saveEmailDraft.bind(null, id, revision), '');
  useUnsavedChanges({ hasChanges: JSON.stringify(draft) !== JSON.stringify(initial), saving: pending });

  function update<Key extends keyof EmailDraft>(field: Key, value: EmailDraft[Key]) {
    setDraft(current => ({ ...current, [field]: value }));
  }

  function usePlaceholder(key: string) {
    if (!Object.hasOwn(placeholders, key)) return;
    const start = bodyInput.current?.selectionStart ?? draft.body.length;
    const end = bodyInput.current?.selectionEnd ?? start;
    const token = `{{${key as EmailPlaceholder}}}`;
    const body = draft.body.slice(0, start) + token + draft.body.slice(end);
    if (body.length > 16000) return;
    update('body', body);
    requestAnimationFrame(() => {
      bodyInput.current?.focus();
      bodyInput.current?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const issues = emailReleaseIssues(draft);
  const rendered = (value: string) => renderEmailText(value, placeholders).text;
  const previewImage = safeEmailPreviewImage(draft.imageUrl);
  const font = draft.font === 'georgia' ? 'Georgia, serif' : draft.font === 'system' ? 'system-ui, sans-serif' : 'inherit';

  return (
    <>
      <section className={styles.profile}>
        <form action={action} className={editorStyles.form}>
          <fieldset className={editorStyles.fields} disabled={pending}>
            {id === null && <div className={editorStyles.columns}>
              <label>Bereich<select name="segment" defaultValue="eigene">
                {Object.entries(segments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
              <label>Art<select name="purpose" defaultValue="transactional"><option value="transactional">Transaktional</option><option value="marketing">Marketing</option></select></label>
            </div>}
            <label>Name der Vorlage<input name="title" required maxLength={120} value={draft.title} onChange={event => update('title', event.target.value)} /></label>
            <label>Betreff<input name="subject" maxLength={180} value={draft.subject} onChange={event => update('subject', event.target.value)} /></label>
            <label>Vorschautext<input name="preheader" maxLength={220} value={draft.preheader} onChange={event => update('preheader', event.target.value)} /></label>
            <div className={editorStyles.columns}>
              <label>Absendername<input name="senderName" maxLength={120} value={draft.senderName} onChange={event => update('senderName', event.target.value)} /></label>
              <label>Antwortadresse<input type="email" name="replyTo" maxLength={254} value={draft.replyTo} onChange={event => update('replyTo', event.target.value)} /></label>
            </div>
            <label>Platzhalter im E-Mail-Text einfügen
              <select value="" onChange={event => usePlaceholder(event.target.value)}>
                <option value="">Platzhalter auswählen</option>
                {Object.keys(placeholders).map(key => <option key={key} value={key}>{key.replaceAll('_', ' ')}</option>)}
              </select>
            </label>
            <label><span id="email-body-label">E-Mail-Text</span>
              <textarea aria-labelledby="email-body-label" ref={bodyInput} name="body" rows={13} maxLength={16000} value={draft.body} onChange={event => update('body', event.target.value)} />
            </label>
            <details>
              <summary>Gestaltung und Button</summary>
              <div className={editorStyles.fields}>
                <label>Buttonbeschriftung<input name="buttonLabel" maxLength={80} value={draft.buttonLabel} onChange={event => update('buttonLabel', event.target.value)} /></label>
                <label>Buttonlink<input name="buttonUrl" maxLength={2048} value={draft.buttonUrl} onChange={event => update('buttonUrl', event.target.value)} /></label>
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
          <h3>{rendered(draft.subject) || 'Ohne Betreff'}</h3>
          {draft.preheader && <p><small>{rendered(draft.preheader)}</small></p>}
          <p className={styles.materialText}>{rendered(draft.body)}</p>
          {draft.buttonLabel && <span className={editorStyles.previewButton} style={{ backgroundColor: draft.accent }}>{rendered(draft.buttonLabel)}</span>}
        </article>
      </section>
    </>
  );
}
