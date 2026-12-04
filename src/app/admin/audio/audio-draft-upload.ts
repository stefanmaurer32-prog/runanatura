type DraftUpload = { id: string; file: File; retry: boolean; seconds?: number };
type Result = { status: 'saved'; redirectTo: string } | { status: 'retry' | 'denied' | 'invalid' | 'license' | 'failed' };

export async function uploadAudioDraft(form: FormData, draft: DraftUpload): Promise<Result> {
  form.set('id', draft.id);
  form.set('audio', draft.file);
  if (draft.seconds !== undefined) form.set('recordedSeconds', String(draft.seconds));
  if (draft.retry) form.set('operation', 'retry');

  const response = await fetch('/admin/audio/hochladen', { method: 'POST', body: form });
  if (response.status === 403) return { status: 'denied' };
  if (!response.ok || !response.url) return { status: 'failed' };

  const destination = new URL(response.url);
  if (destination.origin !== window.location.origin || destination.pathname !== '/admin/audio') {
    return { status: 'failed' };
  }
  const status = destination.searchParams.get('meldung');
  if (status === 'entwurf') return { status: 'saved', redirectTo: destination.pathname + destination.search + '#audio-' + draft.id };
  if (status === 'upload-fortsetzen') return { status: 'retry' };
  if (status === 'klang-lizenz') return { status: 'license' };
  if (status === 'upload-ungueltig') return { status: 'invalid' };
  return { status: 'failed' };
}
