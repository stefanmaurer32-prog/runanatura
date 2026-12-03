'use server';

import { revalidatePath } from 'next/cache';

import { isLegalDocumentType, isValidLegalDocumentVersion } from '../../../../../lib/legal-documents';
import { createClient } from '../../../../../lib/supabase/server';

export type PublicationState =
  | { status: 'idle' }
  | { status: 'published' | 'existing'; version: string }
  | { status: 'stale' | 'blocked' | 'uncertain'; message: string }
  | { status: 'unconfirmed'; message: string };

export async function publishTestDocument(
  documentType: unknown,
  revisionToken: unknown,
  _previous: PublicationState,
  formData: FormData
): Promise<PublicationState> {
  if (formData.get('confirmed') !== 'on') {
    return { status: 'unconfirmed', message: 'Bitte bestätige die Freigabe der Testversion.' };
  }
  if (!isLegalDocumentType(documentType) || typeof revisionToken !== 'string' || !/^[a-f0-9]{64}$/.test(revisionToken)) {
    return { status: 'blocked', message: 'Das Dokument konnte nicht zugeordnet werden.' };
  }

  const bookingsEnabled = { status: 'blocked', message: 'Die Testfreigabe ist nur bei deaktivierten Online-Buchungen verfügbar.' } as const;
  if (process.env.BOOKING_ENABLED === 'true') return bookingsEnabled;

  const uncertain = {
    status: 'uncertain',
    message: 'Die Freigabe konnte nicht bestätigt werden. Prüfe den aktuellen Stand in der Versionshistorie.'
  } as const;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('publish_legal_test_revision', {
      p_document_type: documentType,
      p_revision_token: revisionToken,
      p_confirmed: true
    });

    if (error) {
      switch (error.message) {
        case 'ENTWURF_KONFLIKT':
          return {
            status: 'stale',
            message: 'Der Entwurf wurde seit dieser Vorschau geändert. Lade den aktuellen Stand und prüfe ihn erneut.'
          };
        case 'LEGAL_PUBLICATION_BOOKING_MODE':
          return bookingsEnabled;
        case 'LEGAL_PUBLICATION_EMPTY':
          return { status: 'blocked', message: 'Das Dokument braucht mindestens einen sichtbaren Abschnitt mit Text.' };
        case 'LEGAL_PUBLICATION_ACTIVE_RELEASE':
          return { status: 'blocked', message: 'Für dieses Dokument ist bereits eine reguläre Fassung aktiv. Die Testfreigabe ist gesperrt.' };
        case 'Keine Berechtigung':
          return { status: 'blocked', message: 'Für die Freigabe brauchst du Administratorrechte.' };
        default:
          console.error('[RUNA NATURA] Testfreigabe konnte nicht bestätigt werden', error.code);
          return uncertain;
      }
    }

    if (data?.success !== true || data.document_type !== documentType
      || data.is_test !== true || data.booking_enabled !== false
      || !isValidLegalDocumentVersion(data.version) || !data.version.startsWith('TEST-')) {
      return uncertain;
    }

    revalidatePath('/admin/rechtliches');
    revalidatePath(`/admin/rechtliches/${documentType}/historie`);
    revalidatePath(`/${documentType}`);
    return { status: data.existing === true ? 'existing' : 'published', version: data.version };
  } catch {
    return uncertain;
  }
}
