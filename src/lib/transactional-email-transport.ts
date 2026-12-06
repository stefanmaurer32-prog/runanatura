import 'server-only';

import { emailFaqSegments } from './email-faq-links';
import { sitemapOrigin } from './site-sitemap';
import { isEmailLink } from './email-placeholders';
import { safeEmailPreviewImage, type EmailDraft, type renderEmailDraft } from './email-template';

type Mailbox = { email: string; name?: string };

export type TransactionalEmail = {
  sender: Mailbox;
  recipient: Mailbox;
  replyTo?: Mailbox;
  subject: string;
  text: string;
  html: string;
};

export type TransportResult =
  | { code: 'accepted'; httpStatus: 201 }
  | { code: 'throttled'; httpStatus: 429; retryAfter: number | null }
  | { code: 'rejected'; httpStatus: number }
  | { code: 'uncertain'; httpStatus: number | null };

type EmailTransport = (message: TransactionalEmail) => Promise<TransportResult>;
type Request = (url: string, options: RequestInit) => Promise<Response>;

export const brevoTransactionalUrl = 'https://api.brevo.com/v3/smtp/email';

const htmlEntities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => htmlEntities[character]);
}

export function composeTransactionalEmail(
  draft: EmailDraft,
  content: ReturnType<typeof renderEmailDraft>,
  addresses: { sender: Mailbox; recipient: Mailbox; replyTo?: Mailbox },
  siteOrigin: string
): TransactionalEmail {
  const linkTarget = content.buttonUrl.text.trim();
  const button = content.buttonVisible && isEmailLink(linkTarget)
    ? { label: content.buttonLabel.text.trim(), url: new URL(linkTarget, siteOrigin).href } : null;
  const accent = /^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : '#465d34';
  const font = draft.font === 'georgia' ? 'Georgia,serif'
    : draft.font === 'system' ? 'Arial,sans-serif' : 'Comfortaa,Arial,sans-serif';
  const image = safeEmailPreviewImage(draft.imageUrl);
  const faqOrigin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  const body = emailFaqSegments(content.body.text, faqOrigin ? [siteOrigin, faqOrigin] : [siteOrigin], true)
    .map(part => part.url ? `<a href="${escapeHtml(part.url)}">${escapeHtml(part.text)}</a>`
      : escapeHtml(part.text).replace(/\r?\n/g, '<br>')).join('');
  const logo = draft.showLogo ? `<img src="${escapeHtml(new URL('/images/logo.png', siteOrigin).href)}" width="135" alt="Runa Natura">` : '';
  const cover = image ? `<img src="${escapeHtml(new URL(image, siteOrigin).href)}" width="540" alt="" style="width:100%;height:auto">` : '';
  const action = button ? `<p><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:10px 18px;background:${accent};color:#fff;border-radius:8px;text-decoration:none">${escapeHtml(button.label)}</a></p>` : '';
  const preheader = content.preheader.text ? `<div style="display:none;mso-hide:all">${escapeHtml(content.preheader.text)}</div>` : '';

  return {
    ...addresses,
    subject: content.subject.text.trim(),
    text: [content.body.text, button ? `${button.label} · ${button.url}` : ''].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="de-CH"><meta charset="utf-8"><body style="margin:0;background:#f4f1e9;color:#293c20;font-family:${font}">${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fffefa;border-top:5px solid ${accent}"><tr><td style="padding:24px">${logo}${cover}<p style="line-height:1.6">${body}</p>${action}</td></tr></table></td></tr></table></body></html>`
  };
}

export function createBrevoSandboxTransport(request: Request, apiKey: string): EmailTransport {
  return createBrevoTransport(request, apiKey, true);
}

export function createBrevoTransactionalTransport(request: Request, apiKey: string): EmailTransport {
  return createBrevoTransport(request, apiKey, false);
}

function createBrevoTransport(request: Request, apiKey: string, sandbox: boolean): EmailTransport {
  return async mail => {
    try {
      const response = await request(brevoTransactionalUrl, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'api-key': apiKey },
        body: JSON.stringify({
          sender: mail.sender, to: [mail.recipient], subject: mail.subject,
          textContent: mail.text, htmlContent: mail.html, replyTo: mail.replyTo,
          ...(sandbox ? { headers: { 'X-Sib-Sandbox': 'drop' } } : {})
        }),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000)
      });

      if (response.status === 201) {
        const result: unknown = await response.json().catch(() => null);
        if (result && typeof result === 'object' && 'messageId' in result
          && typeof result.messageId === 'string' && result.messageId.trim()) return { code: 'accepted', httpStatus: 201 };
      }
      if (response.status === 429) {
        const hint = response.headers.get('retry-after');
        const retryAfter = hint && /^\d{1,9}$/.test(hint) ? Number(hint) : null;
        return { code: 'throttled', httpStatus: 429, retryAfter };
      }
      if (response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status)) {
        return { code: 'rejected', httpStatus: response.status };
      }
      return { code: 'uncertain', httpStatus: response.status };
    } catch {
      return { code: 'uncertain', httpStatus: null };
    }
  };
}
