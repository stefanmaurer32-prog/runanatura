'use client';

import styles from './unsaved-changes.module.css';

type Props = {

  hasChanges: boolean;

  saving: boolean;

  conflict: boolean;

  uncertain: boolean;

  accessDenied: boolean;

  canSave: boolean;

  onSave: () => void;

};

export default function UnsavedChangesStatus({

  hasChanges,

  saving,

  conflict,

  uncertain,

  accessDenied,

  canSave,

  onSave

}: Props) {

  let status = 'saved';

  let title = 'Alle Änderungen gespeichert';

  let description =
    'Der lokale Entwurf entspricht dem zuletzt bestätigten Speicherstand.';

  let symbol = '✓';


  if (saving) {

    status = 'saving';

    title = 'Entwurf wird gespeichert …';

    description =
      'Bitte verlasse die Seite während der Speicherung nicht.';

    symbol = '↻';

  } else if (accessDenied) {

    status = 'error';

    title = 'Keine Speicherberechtigung';

    description =
      'Sichere deine lokalen Eingaben und überprüfe deine Anmeldung.';

    symbol = '!';

  } else if (conflict) {

    status = 'error';

    title = 'Bearbeitungskonflikt erkannt';

    description =
      'Sichere deine Eingaben und lade den aktuellen Entwurf neu.';

    symbol = '!';

  } else if (uncertain) {

    status = 'error';

    title = 'Speicherstatus nicht bestätigt';

    description =
      'Überprüfe den aktuellen Datenbankstand, bevor du erneut speicherst.';

    symbol = '!';

  } else if (hasChanges) {

    status = 'dirty';

    title = 'Ungespeicherte Änderungen';

    description =
      'Speichere deine Änderungen, bevor du die Seite verlässt.';

    symbol = '!';

  }


  return (

    <aside

      className={styles.statusBar}

      data-status={status}

      aria-label="Speicherstatus"

    >

      <div className={styles.statusContent}>

        <span

          className={styles.statusIcon}

          aria-hidden="true"

        >

          {symbol}

        </span>


        <div

          className={styles.statusText}

          role="status"

          aria-live="polite"

        >

          <strong>{title}</strong>

          <p>{description}</p>

        </div>

      </div>


      <button

        type="button"

        className={styles.saveButton}

        disabled={!canSave || saving}

        onClick={onSave}

      >

        {saving

          ? 'Wird gespeichert …'

          : 'Entwurf speichern'}

      </button>

    </aside>

  );

}
