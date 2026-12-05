'use client';

import { useEffect, useState } from 'react';

const answerLimit = 5000;

function recoverAnswer(raw: string | null, identity: string, limit: number) {
  if (!raw) return null;
  try {
    const item = JSON.parse(raw) as { identity?: unknown; answer?: unknown } | null;
    return item?.identity === identity && typeof item.answer === 'string' &&
      item.answer.length <= limit && !item.answer.includes('\u0000') ? item.answer : null;
  } catch {
    return null;
  }
}

export function useWorkbookDraft(key: string | null, identity: string, answer: string, savedAnswer: string, limit = answerLimit) {
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [stored, setStored] = useState(false);

  useEffect(() => {
    if (!key) return;
    try {
      const previous = recoverAnswer(sessionStorage.getItem(key), identity, limit);
      if (previous !== null && previous !== savedAnswer) {
        setRecovery(previous);
        setEnabled(true);
      } else {
        sessionStorage.removeItem(key);
      }
      setReady(true);
    } catch {
      setReady(false);
    }
  }, [key, identity, savedAnswer, limit]);

  useEffect(() => {
    if (!key || !ready || recovery !== null) return;
    try {
      const shouldStore = enabled && answer !== savedAnswer && answer.length <= limit && !answer.includes('\u0000');
      if (shouldStore) sessionStorage.setItem(key, JSON.stringify({ identity, answer }));
      else sessionStorage.removeItem(key);
      setStored(shouldStore);
    } catch {
      setStored(false);
    }
  }, [key, identity, ready, recovery, enabled, answer, savedAnswer, limit]);

  return { enabled, setEnabled, ready, recovery, stored, clearRecovery: () => setRecovery(null) };
}
