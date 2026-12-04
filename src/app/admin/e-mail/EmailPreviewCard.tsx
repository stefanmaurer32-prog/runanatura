import { safeEmailPreviewImage, type EmailDraft, type renderEmailDraft } from '../../../lib/email-template';
import styles from '../../mitglieder/members.module.css';
import editorStyles from './email.module.css';

export default function EmailPreviewCard({ draft, content, mobile, showButtonTarget = false }: {
  draft: EmailDraft;
  content: ReturnType<typeof renderEmailDraft>;
  mobile?: boolean;
  showButtonTarget?: boolean;
}) {
  const image = safeEmailPreviewImage(draft.imageUrl);
  const font = draft.font === 'georgia' ? 'Georgia, serif' : draft.font === 'system' ? 'system-ui, sans-serif' : 'inherit';

  return (
    <article className={editorStyles.preview} data-mobile={mobile} style={{ borderTopColor: draft.accent, fontFamily: font }}>
      {draft.showLogo && <img className={editorStyles.logo} src="/images/logo.png" alt="Runa Natura – Zurück zu dir." />}
      {image && <img className={editorStyles.cover} src={image} alt="" />}
      <h3>{content.subject.text || 'Ohne Betreff'}</h3>
      {content.preheader.text && <p><small>{content.preheader.text}</small></p>}
      <p className={styles.materialText}>{content.body.text}</p>
      {content.buttonVisible && (
        <>
          <span className={editorStyles.previewButton} style={{ backgroundColor: draft.accent }}>{content.buttonLabel.text}</span>
          {showButtonTarget && content.buttonUrl.text && <p><small>Buttonziel · {content.buttonUrl.text}</small></p>}
        </>
      )}
    </article>
  );
}
