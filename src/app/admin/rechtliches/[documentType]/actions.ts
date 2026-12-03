'use server';

import {
  saveLegalDocumentDraft,
  type LegalDraftResult
} from '../../../../lib/admin-legal-drafts';

export async function saveLegalDraftAction(
  input: unknown
): Promise<LegalDraftResult> {

  return saveLegalDocumentDraft(input);

}
