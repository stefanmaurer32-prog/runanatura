'use client';

import { formatSwissInteger } from '../../../../lib/format-swiss-integer';

import {
  useRef,
  useState
} from 'react';

import styles from './text-editor.module.css';


type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  disabled?: boolean;
};


type Selection = {
  start: number;
  end: number;
};


export default function LegalTextEditor({

  id,

  value,

  onChange,

  maxLength = 50000,

  disabled = false

}: Props) {

  const textareaRef =
    useRef<HTMLTextAreaElement>(null);

  const selectionRef =
    useRef<Selection | null>(null);

  const [showPreview, setShowPreview] =
    useState(false);

  const [notice, setNotice] =
    useState('');


  // ========================================
  // TEXTSTATISTIK
  // ========================================

  const wordCount = value.trim()
    ? value.trim().split(/\s+/).length
    : 0;

  const paragraphCount = value.trim()
    ? value.trim()
        .split(/\n\s*\n/)
        .filter(Boolean).length
    : 0;


  // ========================================
  // CURSORPOSITION SPEICHERN
  // ========================================

  function rememberSelection() {

    const element = textareaRef.current;

    if (!element) return;

    selectionRef.current = {

      start: element.selectionStart,

      end: element.selectionEnd

    };

  }


  function getSelection(): Selection {

    const element = textareaRef.current;

    if (selectionRef.current) {

      return {

        start: Math.min(
          selectionRef.current.start,
          value.length
        ),

        end: Math.min(
          selectionRef.current.end,
          value.length
        )

      };

    }

    if (
      element
      && document.activeElement === element
    ) {

      return {

        start: element.selectionStart,

        end: element.selectionEnd

      };

    }

    return {

      start: value.length,

      end: value.length

    };

  }


  // ========================================
  // TEXT ERSETZEN
  // ========================================

  function replaceRange(

    start: number,

    end: number,

    replacement: string,

    cursorOffset = replacement.length

  ) {

    if (disabled) return;


    const updated =

      value.slice(0, start)

      + replacement

      + value.slice(end);


    if (updated.length > maxLength) {

      setNotice(

        `Maximal ${formatSwissInteger(maxLength)} Zeichen sind erlaubt.`

      );

      return;

    }


    const cursor = start + cursorOffset;


    onChange(updated);

    setNotice('');


    selectionRef.current = {

      start: cursor,

      end: cursor

    };


    requestAnimationFrame(() => {

      const element = textareaRef.current;

      if (!element) return;

      element.focus();

      element.setSelectionRange(

        cursor,

        cursor

      );

    });

  }


  // ========================================
  // ABSATZ EINFÜGEN
  // ========================================

  function insertParagraph() {

    const { start, end } = getSelection();

    const selected = value.slice(start, end);

    replaceRange(

      start,

      end,

      `\n\n${selected}`

    );

  }


  // ========================================
  // ZWISCHENÜBERSCHRIFT
  // ========================================

  function insertHeading() {

    const { start, end } = getSelection();

    const selected =

      value.slice(start, end).trim()

      || 'Zwischenüberschrift';


    replaceRange(

      start,

      end,

      `\n\n${selected}\n\n`

    );

  }


  // ========================================
  // ZEILEN FORMATIEREN
  // ========================================

  function formatLines(

    mode: 'bullet' | 'number' | 'indent'

  ) {

    const { start, end } = getSelection();


    // Vollständige betroffene Zeilen erfassen.

    const lineStart =

      start === 0

        ? 0

        : value.lastIndexOf(
            '\n',
            start - 1
          ) + 1;


    const searchEnd =

      end > start
      && value[end - 1] === '\n'

        ? end - 1

        : end;


    const nextBreak = value.indexOf(

      '\n',

      searchEnd

    );


    const lineEnd =

      nextBreak === -1

        ? value.length

        : nextBreak;


    const selected = value.slice(

      lineStart,

      lineEnd

    );


    let counter = 0;


    const formatted = selected

      .split('\n')

      .map(line => {

        const clean = line

          .replace(

            /^\s*(?:[•–-]\s+|\d+[.)]\s+)/,

            ''

          )

          .trim();


        if (!clean && selected.trim()) {

          return '';

        }


        const text = clean || 'Neuer Punkt';


        if (mode === 'bullet') {

          return `• ${text}`;

        }


        if (mode === 'number') {

          counter += 1;

          return `${counter}. ${text}`;

        }


        return `    – ${text}`;

      })

      .join('\n');


    replaceRange(

      lineStart,

      lineEnd,

      formatted

    );

  }


  // ========================================
  // TEXTBAUSTEINE
  // ========================================

  function insertTemplate(

    template: string

  ) {

    const { start, end } = getSelection();

    const selected = value.slice(start, end);


    // Markierten Text nicht versehentlich löschen.

    replaceRange(

      start,

      end,

      `${selected}\n\n${template}\n\n`

    );

  }


  // ========================================
  // DARSTELLUNG
  // ========================================

  return (

    <div className={styles.textEditor}>

      <div

        className={styles.toolbar}

        role="group"

        aria-label="Textformatierung"

      >

        <button

          type="button"

          disabled={disabled}

          onClick={insertParagraph}

          title="Neuen Absatz einfügen"

        >

          ¶ Absatz

        </button>


        <button

          type="button"

          disabled={disabled}

          onClick={insertHeading}

          title="Zwischenüberschrift einfügen"

        >

          Überschrift

        </button>


        <button

          type="button"

          disabled={disabled}

          onClick={() => formatLines('bullet')}

          title="Aufzählung erstellen"

        >

          • Liste

        </button>


        <button

          type="button"

          disabled={disabled}

          onClick={() => formatLines('number')}

          title="Nummerierte Liste erstellen"

        >

          1. Nummerierung

        </button>


        <button

          type="button"

          disabled={disabled}

          onClick={() => formatLines('indent')}

          title="Untergeordneten Listenpunkt erstellen"

        >

          ↳ Einzug

        </button>

      </div>


      <div className={styles.templateBar}>

        <label htmlFor={`${id}-template`}>

          Textbaustein

        </label>


        <select

          id={`${id}-template`}

          value=""

          disabled={disabled}

          onChange={event => {

            if (event.target.value) {

              insertTemplate(

                event.target.value

              );

            }

          }}

        >

          <option value="">

            Textbaustein auswählen …

          </option>

          <option value={'1. Geltungsbereich\n\n[Text ergänzen]'}>

            Geltungsbereich

          </option>

          <option value={'Anmeldung und Zahlung\n\n[Text ergänzen]'}>

            Anmeldung und Zahlung

          </option>

          <option value={'Rücktritt und Stornierung\n\n[Text ergänzen]'}>

            Rücktritt und Stornierung

          </option>

          <option value={'Haftung\n\n[Text ergänzen]'}>

            Haftung

          </option>

          <option value={'Bearbeitung personenbezogener Daten\n\n[Text ergänzen]'}>

            Datenbearbeitung

          </option>

          <option value={'Rechte betroffener Personen\n\n[Text ergänzen]'}>

            Datenschutzrechte

          </option>

          <option value={'Kontakt\n\n[Kontaktdaten ergänzen]'}>

            Kontaktinformationen

          </option>

        </select>

      </div>


      <textarea

        ref={textareaRef}

        id={id}

        className={styles.textarea}

        value={value}

        rows={10}

        maxLength={maxLength}

        disabled={disabled}

        spellCheck

        lang="de-CH"

        aria-describedby={`${id}-hint`}

        onSelect={rememberSelection}

        onBlur={rememberSelection}

        onClick={rememberSelection}

        onKeyUp={rememberSelection}

        onChange={event => {

          selectionRef.current = {

            start: event.target.selectionStart,

            end: event.target.selectionEnd

          };

          onChange(event.target.value);

          setNotice('');

        }}

      />


      <div

        id={`${id}-hint`}

        className={styles.statistics}

      >

        <span>

          {formatSwissInteger(wordCount)}

          {' Wörter'}

        </span>

        <span>

          {paragraphCount}

          {' Absätze'}

        </span>

        <span>

          {formatSwissInteger(value.length)}

          {' / '}

          {formatSwissInteger(maxLength)}

          {' Zeichen'}

        </span>

      </div>


      {notice && (

        <p

          className={styles.notice}

          role="status"

        >

          {notice}

        </p>

      )}


      <p className={styles.help}>

        Markiere einen Text, um daraus eine

        Aufzählung oder Nummerierung zu erstellen.

        Textbausteine enthalten Platzhalter und

        müssen individuell ergänzt werden.

      </p>


      <button

        type="button"

        className={styles.previewButton}

        aria-expanded={showPreview}

        aria-controls={`${id}-preview`}

        onClick={() =>

          setShowPreview(current => !current)

        }

      >

        {showPreview

          ? 'Textvorschau schliessen'

          : 'Textvorschau anzeigen'}

      </button>


      {showPreview && (

        <div

          id={`${id}-preview`}

          className={styles.preview}

        >

          <span className={styles.previewLabel}>

            TEXTVORSCHAU

          </span>

          <div className={styles.previewContent}>

            {value || 'Noch kein Text vorhanden.'}

          </div>

        </div>

      )}

    </div>

  );

}
