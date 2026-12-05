'use client';

import { useEffect, useState } from 'react';

const limit = 5000;

function recoverAnswer(raw: string | null, identity: string) {
  if (!raw) return null;
  try {
    const item = JSON.parse(raw) as { identity?: unknown; answer?: unknown } | null;
    return item?.identity === identity && typeof item.answer === 'string' &&
      item.answer.length <= limit && !item.answer.includes('\u0000') ? item.answer : null;
  } catch {
    return null;
  }
}

export function useWorkbookDraft(key: string, identity: string, answer: string, savedAnswer: string) {
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [stored, setStored] = useState(false);

  useEffect(() => {
    try {
      const previous = recoverAnswer(sessionStorage.getItem(key), identity);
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
  }, [key, identity, savedAnswer]);

  useEffect(() => {
    if (!ready || recovery !== null) return;
    try {
      const shouldStore = enabled && answer !== savedAnswer && answer.length <= limit && !answer.includes('\u0000');
      if (shouldStore) sessionStorage.setItem(key, JSON.stringify({ identity, answer }));
      else sessionStorage.removeItem(key);
      setStored(shouldStore);
    } catch {
      setStored(false);
    }
  }, [key, identity, ready, recovery, enabled, answer, savedAnswer]);

  return { enabled, setEnabled, ready, recovery, stored, clearRecovery: () => setRecovery(null) };
}
