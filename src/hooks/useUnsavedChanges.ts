'use client';

import { useEffect } from 'react';

type Options = {
  hasChanges: boolean;
  saving?: boolean;
  uncertain?: boolean;
  conflict?: boolean;
};

export function useUnsavedChanges({

  hasChanges,
  saving = false,
  uncertain = false,
  conflict = false

}: Options) {

  const shouldProtect =
    hasChanges
    || saving
    || uncertain
    || conflict;

  useEffect(() => {

    if (!shouldProtect) return;

    // Browser schliessen, neu laden
    // oder externe Webseite aufrufen.

    function handleBeforeUnload(
      event: BeforeUnloadEvent
    ) {

      event.preventDefault();

      event.returnValue = '';

    }

    window.addEventListener(
      'beforeunload',
      handleBeforeUnload
    );

    return () => {

      window.removeEventListener(
        'beforeunload',
        handleBeforeUnload
      );

    };

  }, [shouldProtect]);


  useEffect(() => {

    if (!shouldProtect) return;

    // Interne und externe Navigationslinks.

    function handleLinkClick(
      event: MouseEvent
    ) {

      if (
        event.defaultPrevented
        || event.button !== 0
        || event.ctrlKey
        || event.metaKey
        || event.shiftKey
        || event.altKey
      ) {

        return;

      }

      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const link = target.closest('a[href]');

      if (!(link instanceof HTMLAnchorElement)) {
        return;
      }

      // Links mit eigener Sicherheitsabfrage.

      if (
        link.dataset.unsavedGuard === 'manual'
      ) {
        return;
      }

      // Downloads und neue Fenster
      // verlassen den aktuellen Editor nicht.

      if (
        link.hasAttribute('download')
        || (
          link.target
          && link.target.toLowerCase() !== '_self'
        )
      ) {

        return;

      }

      let destination: URL;

      try {

        destination = new URL(
          link.href,
          window.location.href
        );

      } catch {

        return;

      }

      if (
        destination.protocol !== 'http:'
        && destination.protocol !== 'https:'
      ) {

        return;

      }

      const current = new URL(
        window.location.href
      );

      // Sprungmarken innerhalb derselben Seite.

      if (
        destination.origin === current.origin
        && destination.pathname === current.pathname
        && destination.search === current.search
        && destination.hash
      ) {

        return;

      }

      // Während einer Speicherung
      // keine Navigation erlauben.

      if (saving) {

        event.preventDefault();

        event.stopImmediatePropagation();

        window.alert(
          'Der Entwurf wird momentan gespeichert. Bitte warte, bis die Speicherung abgeschlossen ist.'
        );

        return;

      }

      // Externe Links werden bereits durch
      // beforeunload geschützt.

      if (
        destination.origin !== current.origin
      ) {

        return;

      }

      const message = uncertain || conflict

        ? 'Der aktuelle Speicherstand muss überprüft werden. Möchtest du die Seite trotzdem verlassen?'

        : 'Du hast ungespeicherte Änderungen. Möchtest du die Seite trotzdem verlassen?';

      const confirmed = window.confirm(message);

      if (!confirmed) {

        event.preventDefault();

        event.stopImmediatePropagation();

      }

    }

    document.addEventListener(
      'click',
      handleLinkClick,
      true
    );

    return () => {

      document.removeEventListener(
        'click',
        handleLinkClick,
        true
      );

    };

  }, [
    shouldProtect,
    saving,
    uncertain,
    conflict
  ]);

  return {
    shouldProtect
  };

}
