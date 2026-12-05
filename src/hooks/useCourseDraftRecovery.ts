'use client';

import { useEffect, useState } from 'react';
import { readCourseDraftRecovery } from '../lib/course-draft-recovery';
import type { MaterialContent } from '../lib/runa-courses';

export function useCourseDraftRecovery(
  scope: { memberId: string; slug: string; revision: number } | null,
  draft: MaterialContent,
  changed: boolean
) {
  const key = scope ? `runa:course-draft:v1:${scope.memberId}:${scope.slug}` : null;
  const revision = scope?.revision;
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState<MaterialContent | null>(null);
  const [stored, setStored] = useState(false);

  useEffect(() => {
    if (!key || revision === undefined) return;
    try {
      const value = readCourseDraftRecovery(sessionStorage.getItem(key));
      if (value && value.revision > revision) return;
      if (value?.revision === revision) setRecovery(value.content);
      else sessionStorage.removeItem(key);
      setReady(true);
    } catch {
      setReady(false);
    }
  }, [key, revision]);

  useEffect(() => {
    if (!key || revision === undefined || !ready || recovery) return;
    try {
      if (changed) sessionStorage.setItem(key, JSON.stringify({ revision, content: draft }));
      else sessionStorage.removeItem(key);
      setStored(changed);
    } catch {
      setStored(false);
    }
  }, [key, revision, ready, recovery, draft, changed]);

  return { recovery, stored, clearRecovery: () => setRecovery(null) };
}
