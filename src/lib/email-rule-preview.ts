import { emailPlaceholderRenderer, type EmailPlaceholder, type EmailSourceValues } from './email-placeholders';
import type { OffsetUnit, RuleEvent } from './email-schedule';
import { blankDraft, emailDraftIssues, renderEmailDraft, type EmailTemplate } from './email-template';

export type PreviewRule = {
  id: string; title: string; template_id: string; trigger_event: RuleEvent;
  offset_amount: number; offset_unit: OffsetUnit;
};

export const emailPreviewDateTime = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich'
});

export function previewRuleMessage(template: EmailTemplate | undefined, placeholders: EmailPlaceholder[], values: EmailSourceValues) {
  const available = template && !template.trashed_at;
  const version = available ? template.released ?? template.draft : null;
  const draft = version ? { ...blankDraft, ...version } : null;
  const content = draft && template
    ? renderEmailDraft(draft, emailPlaceholderRenderer(placeholders, template.segment, 'delivery', values)) : null;
  const issues = content && draft ? emailDraftIssues(draft, content) : [];
  return { template, draft, content, issues, isReleased: Boolean(available && template.released) };
}

export type EmailRuleMessage = ReturnType<typeof previewRuleMessage> & {
  rule: PreviewRule; reason: string | null; dueAt: string | null; pastDue: boolean;
};
