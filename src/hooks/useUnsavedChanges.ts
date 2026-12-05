'use client';

import { useEffect } from 'react';

type Options = {
  hasChanges: boolean;
  saving?: boolean;
  uncertain?: boolean;
  conflict?: boolean;
};

const protections = new Map<symbol, Options>();
let approvedUnloadUntil = 0;

function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (Date.now() < approvedUnloadUntil) {
    approvedUnloadUntil = 0;
    return;
  }
  event.preventDefault();
  event.returnValue = '';
}

function permitNavigation() {
  const active = Array.from(protections.values());
  if (active.some(protection => protection.saving)) {
    window.alert('Eine Eingabe wird gerade gespeichert. Bitte warte, bis die Speicherung abgeschlossen ist.');
    return false;
  }

  const message = active.some(protection => protection.uncertain || protection.conflict)
    ? 'Der aktuelle Speicherstand muss überprüft werden. Möchtest du die Seite trotzdem verlassen?'
    : 'Du hast ungespeicherte Änderungen. Möchtest du die Seite trotzdem verlassen?';
  return window.confirm(message);
}

function handleLinkClick(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement) || link.dataset.unsavedGuard === 'manual' || link.hasAttribute('download') ||
    (link.target && link.target.toLowerCase() !== '_self')) return;

  const current = new URL(window.location.href);
  let destination: URL;
  try {
    destination = new URL(link.href, current);
  } catch {
    return;
  }
  // External links are covered by beforeunload, and same-page anchors preserve the editor.
  if (!['http:', 'https:'].includes(destination.protocol) ||
    (destination.origin === current.origin && destination.pathname === current.pathname &&
      destination.search === current.search && destination.hash)) return;
  if (destination.origin !== current.origin && !Array.from(protections.values()).some(protection => protection.saving)) return;

  approvedUnloadUntil = 0;
  if (permitNavigation()) {
    // A standard link can immediately trigger beforeunload after the user confirms.
    approvedUnloadUntil = Date.now() + 1000;
  } else {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}

function handleNavigationSubmit(event: SubmitEvent) {
  if (event.defaultPrevented || !(event.target instanceof HTMLFormElement) ||
    event.target.dataset.unsavedGuard !== 'navigation') return;

  if (!permitNavigation()) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}

export function useUnsavedChanges({ hasChanges, saving = false, uncertain = false, conflict = false }: Options) {
  const shouldProtect = hasChanges || saving || uncertain || conflict;

  useEffect(() => {
    if (!shouldProtect) return;
    if (!protections.size) {
      window.addEventListener('beforeunload', handleBeforeUnload);
      document.addEventListener('click', handleLinkClick, true);
      document.addEventListener('submit', handleNavigationSubmit, true);
    }

    const key = Symbol();
    protections.set(key, { hasChanges, saving, uncertain, conflict });
    return () => {
      protections.delete(key);
      if (!protections.size) {
        approvedUnloadUntil = 0;
        window.removeEventListener('beforeunload', handleBeforeUnload);
        document.removeEventListener('click', handleLinkClick, true);
        document.removeEventListener('submit', handleNavigationSubmit, true);
      }
    };
  }, [shouldProtect, hasChanges, saving, uncertain, conflict]);

  return { shouldProtect };
}
