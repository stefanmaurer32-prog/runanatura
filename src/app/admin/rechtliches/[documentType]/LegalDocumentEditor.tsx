'use client';

import Link from 'next/link';

import {
  useState,
  useRef
} from 'react';

import type {
  LegalDocumentDraft
} from '../../../../lib/admin-legal-drafts';

import LegalTextEditor from './LegalTextEditor';

import styles from './editor.module.css';


// ============================================
// RUNA NATURA
// RECHTLICHER DOKUMENTEDITOR
// ============================================


// ============================================
// DATENTYPEN
// ============================================

type Props = {
  initialDraft: LegalDocumentDraft;
};


type EditorSection = {
  localKey: string;
  id: string | null;
  title: string;
  subtitle: string;
  content: string;
  visible: boolean;
  sectionType: string | null;
};


// ============================================
// DATEN VORBEREITEN
// ============================================

function prepareSections(
  draft: LegalDocumentDraft
): EditorSection[] {

  return draft.sections.map(section => ({

    localKey: section.id,

    id: section.id,

    title: section.title,

    subtitle: section.subtitle,

    content: section.content,

    visible: section.visible,

    sectionType: section.section_type

  }));

}


// ============================================
// DATUM FORMATIEREN
// ============================================

function formatDate(
  value: string | null
): string {

  if (!value) {
    return 'Nicht verfügbar';
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return 'Nicht verfügbar';
  }

  return new Intl.DateTimeFormat(
    'de-CH',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Europe/Zurich'
    }
  ).format(date);

}


// ============================================
// DOKUMENTEDITOR
// ============================================

export default function LegalDocumentEditor({

  initialDraft

}: Props) {

  const [title, setTitle] = useState(
    initialDraft.title
  );

  const [sections, setSections] = useState<
    EditorSection[]
  >(
    () => prepareSections(initialDraft)
  );

  const [showPreview, setShowPreview] =
    useState(false);

  const [notice, setNotice] =
    useState('');

  const [collapsedSections, setCollapsedSections] =
    useState<string[]>([]);

  const nextKey = useRef(1);


  const documentLabel =
    initialDraft.document_type === 'agb'
      ? 'Allgemeine Geschäftsbedingungen'
      : 'Datenschutzerklärung';


  const publicUrl =
    initialDraft.document_type === 'agb'
      ? '/agb'
      : '/datenschutz';


  // ========================================
  // ÄNDERUNGEN ERKENNEN
  // ========================================

  const hasChanges =
    title !== initialDraft.title
    || JSON.stringify(sections) !==
       JSON.stringify(
         prepareSections(initialDraft)
       );


  const visibleSections = sections.filter(
    section => section.visible
  );


  const totalCharacters = sections.reduce(
    (sum, section) =>
      sum + section.content.length,
    0
  );


  // ========================================
  // ABSCHNITT BEARBEITEN
  // ========================================

  function updateSection(

    localKey: string,

    changes: Partial<
      Pick<
        EditorSection,
        'title' |
        'subtitle' |
        'content' |
        'visible'
      >
    >

  ) {

    setSections(current =>
      current.map(section =>
        section.localKey === localKey
          ? {
              ...section,
              ...changes
            }
          : section
      )
    );

    setNotice('');

  }


  // ========================================
  // ABSCHNITT HINZUFÜGEN
  // ========================================

  function addSection() {

    if (sections.length >= 100) {

      setNotice(
        'Maximal 100 Abschnitte sind erlaubt.'
      );

      return;

    }

    const localKey =
      `new-section-${nextKey.current++}`;

    const newSection: EditorSection = {

      localKey,

      id: null,

      title: 'Neuer Abschnitt',

      subtitle: '',

      content: '',

      visible: true,

      sectionType: 'text'

    };

    setSections(current => [

      ...current,

      newSection

    ]);

    setNotice(
      'Ein neuer Abschnitt wurde hinzugefügt.'
    );

  }


  // ========================================
  // ABSCHNITT ENTFERNEN
  // ========================================

  function removeSection(
    localKey: string
  ) {

    if (sections.length <= 1) {

      setNotice(
        'Mindestens ein Abschnitt muss erhalten bleiben.'
      );

      return;

    }

    const confirmed = window.confirm(

      'Möchtest du diesen Abschnitt aus dem Entwurf entfernen? Die veröffentlichte Version bleibt unverändert.'

    );

    if (!confirmed) {
      return;
    }

    setSections(current =>
      current.filter(section =>
        section.localKey !== localKey
      )
    );

    setCollapsedSections(current =>
      current.filter(key =>
        key !== localKey
      )
    );

    setNotice(
      'Abschnitt aus dem lokalen Entwurf entfernt.'
    );

  }


  // ========================================
  // REIHENFOLGE ÄNDERN
  // ========================================

  function moveSection(

    index: number,

    direction: -1 | 1

  ) {

    setSections(current => {

      const target = index + direction;

      if (
        target < 0
        || target >= current.length
      ) {
        return current;
      }

      const updated = [...current];

      [
        updated[index],
        updated[target]
      ] = [
        updated[target],
        updated[index]
      ];

      return updated;

    });

    setNotice('');

  }


  // ========================================
  // ABSCHNITT EIN- UND AUSKLAPPEN
  // ========================================

  function toggleSection(
    localKey: string
  ) {

    setCollapsedSections(current =>

      current.includes(localKey)

        ? current.filter(key =>
            key !== localKey
          )

        : [...current, localKey]

    );

  }


  // ========================================
  // LOKALE ÄNDERUNGEN VERWERFEN
  // ========================================

  function resetEditor() {

    if (!hasChanges) {
      return;
    }

    const confirmed = window.confirm(

      'Möchtest du alle ungespeicherten Änderungen verwerfen?'

    );

    if (!confirmed) {
      return;
    }

    setTitle(initialDraft.title);

    setSections(
      prepareSections(initialDraft)
    );

    setCollapsedSections([]);

    setNotice(
      'Alle lokalen Änderungen wurden verworfen.'
    );

  }


  // ========================================
  // DARSTELLUNG
  // ========================================

  return (

    <div className={styles.editor}>


      {/* ===================================
          KOPFBEREICH
      =================================== */}

      <header className={styles.editorHeader}>

        <div>

          <span className={styles.eyebrow}>

            RUNA NATURA · DOKUMENTVERWALTUNG

          </span>

          <h1>{documentLabel}</h1>

          <p>

            Bearbeite die Inhalte deines
            rechtlichen Dokuments.

          </p>

        </div>

        <span className={styles.statusBadge}>

          {hasChanges

            ? 'Ungespeicherte Änderungen'

            : 'Entwurf'}

        </span>

      </header>


      {/* ===================================
          DOKUMENTNAVIGATION
      =================================== */}

      <nav

        className={styles.documentNavigation}

        aria-label="Dokumentauswahl"

      >

        <Link

          href="/admin/rechtliches/agb"

          className={

            initialDraft.document_type === 'agb'

              ? styles.activeTab

              : styles.inactiveTab

          }

          aria-current={

            initialDraft.document_type === 'agb'

              ? 'page'

              : undefined

          }

          onClick={event => {

            if (

              hasChanges

              && initialDraft.document_type !== 'agb'

              && !window.confirm(

                'Ungespeicherte Änderungen gehen verloren. Trotzdem wechseln?'

              )

            ) {

              event.preventDefault();

            }

          }}

        >

          AGB

        </Link>


        <Link

          href="/admin/rechtliches/datenschutz"

          className={

            initialDraft.document_type === 'datenschutz'

              ? styles.activeTab

              : styles.inactiveTab

          }

          aria-current={

            initialDraft.document_type === 'datenschutz'

              ? 'page'

              : undefined

          }

          onClick={event => {

            if (

              hasChanges

              && initialDraft.document_type !== 'datenschutz'

              && !window.confirm(

                'Ungespeicherte Änderungen gehen verloren. Trotzdem wechseln?'

              )

            ) {

              event.preventDefault();

            }

          }}

        >

          Datenschutz

        </Link>

      </nav>


      {/* ===================================
          SICHERHEITSHINWEIS
      =================================== */}

      <div className={styles.securityNotice}>

        <strong>

          Geschützter Bearbeitungsbereich

        </strong>

        <p>

          Deine Änderungen werden nicht
          automatisch veröffentlicht.
          Die aktuell gültige Dokumentversion
          bleibt unverändert.

        </p>

      </div>


      {/* ===================================
          DOKUMENTSTATISTIKEN
      =================================== */}

      <div className={styles.statsGrid}>

        <div className={styles.statCard}>

          <span>Abschnitte</span>

          <strong>

            {sections.length}

          </strong>

        </div>


        <div className={styles.statCard}>

          <span>Sichtbare Abschnitte</span>

          <strong>

            {visibleSections.length}

          </strong>

        </div>


        <div className={styles.statCard}>

          <span>Zeichen</span>

          <strong>

            {totalCharacters.toLocaleString('de-CH')}

          </strong>

        </div>


        <div className={styles.statCard}>

          <span>Zuletzt gespeichert</span>

          <strong className={styles.dateValue}>

            {formatDate(initialDraft.updated_at)}

          </strong>

        </div>

      </div>


      {/* ===================================
          DOKUMENTINFORMATIONEN
      =================================== */}

      <section className={styles.panel}>

        <h2>Dokumentinformationen</h2>

        <label

          className={styles.fieldLabel}

          htmlFor="document-title"

        >

          Dokumenttitel

        </label>


        <input

          id="document-title"

          className={styles.input}

          type="text"

          value={title}

          maxLength={280}

          onChange={event => {

            setTitle(event.target.value);

            setNotice('');

          }}

        />


        <span className={styles.fieldHint}>

          {title.length} / 280 Zeichen

        </span>

      </section>


      {/* ===================================
          DOKUMENTABSCHNITTE
      =================================== */}

      <section

        className={styles.sectionsArea}

        aria-labelledby="sections-heading"

      >

        <div className={styles.sectionHeading}>

          <div>

            <h2 id="sections-heading">

              Dokumentabschnitte

            </h2>

            <p>

              Bearbeite, formatiere und sortiere
              die einzelnen Inhaltsbereiche.

            </p>

          </div>


          <button

            type="button"

            className={styles.secondaryButton}

            onClick={addSection}

            disabled={sections.length >= 100}

          >

            + Abschnitt hinzufügen

          </button>

        </div>


        {/* LEERER ENTWURF */}

        {sections.length === 0 && (

          <div className={styles.panel}>

            <p>

              Dieses Dokument enthält
              noch keine Abschnitte.

            </p>

          </div>

        )}


        {/* ALLE ABSCHNITTE */}

        {sections.map((section, index) => {

          const collapsed =
            collapsedSections.includes(
              section.localKey
            );

          const fieldId =
            `section-${section.localKey}`;


          return (

            <article

              key={section.localKey}

              className={styles.sectionCard}

            >


              {/* ABSCHNITTSKOPF */}

              <div className={styles.sectionHeader}>

                <div className={styles.sectionIdentity}>

                  <span className={styles.sectionNumber}>

                    {index + 1}

                  </span>


                  <div>

                    <h3>

                      {section.title.trim()

                        || `Abschnitt ${index + 1}`}

                    </h3>


                    <span className={styles.sectionMeta}>

                      {section.visible

                        ? 'Sichtbar'

                        : 'Ausgeblendet'}

                      {' · '}

                      {section.id

                        ? 'Bestehender Abschnitt'

                        : 'Neuer Abschnitt'}

                    </span>

                  </div>

                </div>


                {/* ABSCHNITTSAKTIONEN */}

                <div className={styles.sectionActions}>


                  {/* NACH OBEN */}

                  <button

                    type="button"

                    className={styles.iconButton}

                    disabled={index === 0}

                    onClick={() =>
                      moveSection(index, -1)
                    }

                    aria-label="Abschnitt nach oben verschieben"

                    title="Nach oben"

                  >

                    ↑

                  </button>


                  {/* NACH UNTEN */}

                  <button

                    type="button"

                    className={styles.iconButton}

                    disabled={
                      index === sections.length - 1
                    }

                    onClick={() =>
                      moveSection(index, 1)
                    }

                    aria-label="Abschnitt nach unten verschieben"

                    title="Nach unten"

                  >

                    ↓

                  </button>


                  {/* EIN- UND AUSKLAPPEN */}

                  <button

                    type="button"

                    className={styles.iconButton}

                    onClick={() =>
                      toggleSection(section.localKey)
                    }

                    aria-expanded={!collapsed}

                    aria-controls={`${fieldId}-body`}

                    aria-label={

                      collapsed

                        ? 'Abschnitt ausklappen'

                        : 'Abschnitt einklappen'

                    }

                  >

                    {collapsed ? '+' : '−'}

                  </button>


                  {/* ENTFERNEN */}

                  <button

                    type="button"

                    className={styles.deleteButton}

                    disabled={sections.length <= 1}

                    onClick={() =>
                      removeSection(section.localKey)
                    }

                  >

                    Entfernen

                  </button>

                </div>

              </div>


              {/* ABSCHNITTSINHALT */}

              {!collapsed && (

                <div

                  id={`${fieldId}-body`}

                  className={styles.sectionBody}

                >


                  {/* ÜBERSCHRIFT */}

                  <div className={styles.fieldGroup}>

                    <label

                      htmlFor={`${fieldId}-title`}

                      className={styles.fieldLabel}

                    >

                      Überschrift

                    </label>


                    <input

                      id={`${fieldId}-title`}

                      className={styles.input}

                      type="text"

                      value={section.title}

                      maxLength={280}

                      onChange={event =>

                        updateSection(

                          section.localKey,

                          {
                            title: event.target.value
                          }

                        )

                      }

                    />

                  </div>


                  {/* UNTERTITEL */}

                  <div className={styles.fieldGroup}>

                    <label

                      htmlFor={`${fieldId}-subtitle`}

                      className={styles.fieldLabel}

                    >

                      Untertitel

                    </label>


                    <input

                      id={`${fieldId}-subtitle`}

                      className={styles.input}

                      type="text"

                      value={section.subtitle}

                      maxLength={500}

                      placeholder="Optional"

                      onChange={event =>

                        updateSection(

                          section.localKey,

                          {
                            subtitle: event.target.value
                          }

                        )

                      }

                    />

                  </div>


                  {/* =================================
                      NEUER TEXTEDITOR

                      Absätze
                      Zwischenüberschriften
                      Aufzählungen
                      Nummerierungen
                      Einzüge
                      Textbausteine
                      Wortzähler
                      Absatzzähler
                      Zeichenzähler
                      Textvorschau
                  ================================= */}

                  <div className={styles.fieldGroup}>

                    <label

                      htmlFor={`${fieldId}-content`}

                      className={styles.fieldLabel}

                    >

                      Dokumententext

                    </label>


                    <LegalTextEditor

                      id={`${fieldId}-content`}

                      value={section.content}

                      maxLength={50000}

                      onChange={value =>

                        updateSection(

                          section.localKey,

                          {
                            content: value
                          }

                        )

                      }

                    />

                  </div>


                  {/* SICHTBARKEIT */}

                  <label className={styles.checkboxLabel}>

                    <input

                      type="checkbox"

                      checked={section.visible}

                      onChange={event =>

                        updateSection(

                          section.localKey,

                          {
                            visible: event.target.checked
                          }

                        )

                      }

                    />

                    Abschnitt sichtbar

                  </label>

                </div>

              )}

            </article>

          );

        })}


        {/* WEITEREN ABSCHNITT HINZUFÜGEN */}

        <button

          type="button"

          className={styles.addSectionButton}

          onClick={addSection}

          disabled={sections.length >= 100}

        >

          + Weiteren Abschnitt hinzufügen

        </button>

      </section>


      {/* ===================================
          STATUSMELDUNGEN
      =================================== */}

      {notice && (

        <div

          className={styles.notice}

          role="status"

        >

          {notice}

        </div>

      )}


      {/* ===================================
          GESAMTE DOKUMENTVORSCHAU
      =================================== */}

      {showPreview && (

        <section

          className={styles.preview}

          aria-labelledby="preview-heading"

        >

          <div className={styles.previewHeader}>

            <span className={styles.eyebrow}>

              LOKALE ENTWURFSVORSCHAU

            </span>


            <h2 id="preview-heading">

              {title.trim() || documentLabel}

            </h2>


            <p>

              Diese Vorschau ist nicht veröffentlicht.

            </p>

          </div>


          {visibleSections.length === 0 && (

            <p>

              Keine sichtbaren Abschnitte vorhanden.

            </p>

          )}


          {visibleSections.map(section => (

            <div

              key={section.localKey}

              className={styles.previewSection}

            >


              {section.title && (

                <h3>{section.title}</h3>

              )}


              {section.subtitle && (

                <h4>{section.subtitle}</h4>

              )}


              <p>{section.content}</p>

            </div>

          ))}

        </section>

      )}


      {/* ===================================
          DOKUMENTAKTIONEN
      =================================== */}

      <section className={styles.actionPanel}>

        <div>

          <h2>Dokumentaktionen</h2>

          <p>

            Die Speicherfunktion wird
            im nächsten Entwicklungsschritt
            freigeschaltet.

          </p>

        </div>


        <div className={styles.actionGrid}>


          {/* ENTWURF SPEICHERN */}

          <button

            type="button"

            className={styles.primaryButton}

            disabled

          >

            Entwurf speichern

          </button>


          {/* VORSCHAU */}

          <button

            type="button"

            className={styles.secondaryButton}

            onClick={() =>
              setShowPreview(current => !current)
            }

            aria-expanded={showPreview}

          >

            {showPreview

              ? 'Vorschau schliessen'

              : 'Vorschau anzeigen'}

          </button>


          {/* ÄNDERUNGEN VERWERFEN */}

          <button

            type="button"

            className={styles.secondaryButton}

            disabled={!hasChanges}

            onClick={resetEditor}

          >

            Änderungen verwerfen

          </button>


          {/* VERÖFFENTLICHTE VERSION */}

          <Link

            href={publicUrl}

            target="_blank"

            rel="noopener noreferrer"

            className={styles.secondaryButton}

          >

            Veröffentlichte Version

          </Link>

        </div>


        {/* ENTWICKLUNGSHINWEIS */}

        <div className={styles.developmentNotice}>

          <strong>Entwicklungsmodus</strong>

          <p>

            Änderungen bleiben momentan
            ausschliesslich in diesem Browserfenster.
            Beim Neuladen der Seite gehen sie verloren.

          </p>

        </div>

      </section>


      {/* ===================================
          FOOTER
      =================================== */}

      <footer className={styles.editorFooter}>

        <Link

          href="/admin/rechtliches"

          className={styles.secondaryButton}

          onClick={event => {

            if (

              hasChanges

              && !window.confirm(

                'Ungespeicherte Änderungen gehen verloren. Möchtest du zurück zur Übersicht?'

              )

            ) {

              event.preventDefault();

            }

          }}

        >

          ← Zur Dokumentenverwaltung

        </Link>

      </footer>

    </div>

  );

}
