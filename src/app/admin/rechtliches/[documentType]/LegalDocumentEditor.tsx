'use client';

import Link from 'next/link';

import {
  useState,
  useRef
} from 'react';

import type {
  LegalDocumentDraft,
  LegalDraftSaveInput
} from '../../../../lib/admin-legal-drafts';

import {
  saveLegalDraftAction
} from './actions';

import LegalTextEditor from './LegalTextEditor';

import styles from './editor.module.css';


// ============================================
// RUNA NATURA
// RECHTLICHER DOKUMENTEDITOR
// MIT GESCHÜTZTER SPEICHERFUNKTION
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

type Notice = {
  type: 'success' | 'error' | 'info';
  text: string;
};


// ============================================
// ABSCHNITTE VORBEREITEN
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

  // Zuletzt bestätigter Datenbankstand.

  const [savedDraft, setSavedDraft] =
    useState(initialDraft);


  // Lokaler Bearbeitungsstand.

  const [title, setTitle] =
    useState(initialDraft.title);

  const [sections, setSections] =
    useState<EditorSection[]>(
      () => prepareSections(initialDraft)
    );


  // Oberflächenstatus.

  const [showPreview, setShowPreview] =
    useState(false);

  const [notice, setNotice] =
    useState<Notice | null>(null);

  const [collapsedSections, setCollapsedSections] =
    useState<string[]>([]);


  // Speicherstatus.

  const [saving, setSaving] =
    useState(false);

  const [conflict, setConflict] =
    useState(false);

  const [uncertain, setUncertain] =
    useState(false);

  const [accessDenied, setAccessDenied] =
    useState(false);


  // Verhindert doppelte Speichervorgänge.

  const savingRef = useRef(false);

  const nextKey = useRef(1);


  const documentLabel =
    initialDraft.document_type === 'agb'
      ? 'Allgemeine Geschäftsbedingungen'
      : 'Datenschutzerklärung';


  const publicUrl =
    initialDraft.document_type === 'agb'
      ? '/agb'
      : '/datenschutz';


// ============================================
// ÄNDERUNGEN ERKENNEN
// ============================================

  const hasChanges =

    title !== savedDraft.title

    || JSON.stringify(sections) !==

       JSON.stringify(
         prepareSections(savedDraft)
       );


  const visibleSections = sections.filter(
    section => section.visible
  );


  const totalCharacters = sections.reduce(

    (sum, section) =>
      sum + section.content.length,

    0

  );


  const canSave =

    hasChanges

    && !saving

    && !conflict

    && !uncertain

    && !accessDenied;


// ============================================
// STATUSMELDUNGEN
// ============================================

  function clearNotice() {

    if (
      !conflict
      && !uncertain
      && !accessDenied
    ) {

      setNotice(null);

    }

  }


// ============================================
// ABSCHNITT BEARBEITEN
// ============================================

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

    if (savingRef.current) return;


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

    clearNotice();

  }


// ============================================
// ABSCHNITT HINZUFÜGEN
// ============================================

  function addSection() {

    if (savingRef.current) return;


    if (sections.length >= 100) {

      setNotice({

        type: 'error',

        text: 'Maximal 100 Abschnitte sind erlaubt.'

      });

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


    if (!conflict && !uncertain && !accessDenied) {

      setNotice({

        type: 'info',

        text: 'Ein neuer Abschnitt wurde hinzugefügt.'

      });

    }

  }


// ============================================
// ABSCHNITT ENTFERNEN
// ============================================

  function removeSection(
    localKey: string
  ) {

    if (savingRef.current) return;


    if (sections.length <= 1) {

      setNotice({

        type: 'error',

        text: 'Mindestens ein Abschnitt muss erhalten bleiben.'

      });

      return;

    }


    const confirmed = window.confirm(

      'Möchtest du diesen Abschnitt aus dem Entwurf entfernen? Die veröffentlichte Version bleibt unverändert.'

    );


    if (!confirmed) return;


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


    clearNotice();

  }


// ============================================
// REIHENFOLGE ÄNDERN
// ============================================

  function moveSection(

    index: number,

    direction: -1 | 1

  ) {

    if (savingRef.current) return;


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


    clearNotice();

  }


// ============================================
// ABSCHNITT EIN- UND AUSKLAPPEN
// ============================================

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


// ============================================
// LOKALE ÄNDERUNGEN VERWERFEN
// ============================================

  function resetEditor() {

    if (
      savingRef.current
      || !hasChanges
    ) {

      return;

    }


    const confirmed = window.confirm(

      'Möchtest du alle ungespeicherten Änderungen verwerfen und zum zuletzt bestätigten Speicherstand zurückkehren?'

    );


    if (!confirmed) return;


    setTitle(savedDraft.title);

    setSections(
      prepareSections(savedDraft)
    );

    setCollapsedSections([]);


    if (!conflict && !uncertain && !accessDenied) {

      setNotice({

        type: 'info',

        text: 'Alle lokalen Änderungen wurden verworfen.'

      });

    }

  }


// ============================================
// LOKALE EINGABEN SICHERN
// ============================================

  function downloadLocalDraft() {

    const backup = {

      document_type:
        savedDraft.document_type,

      title,

      created_at:
        new Date().toISOString(),

      sections: sections.map(section => ({

        id: section.id,

        title: section.title,

        subtitle: section.subtitle,

        content: section.content,

        visible: section.visible

      }))

    };


    const blob = new Blob(

      [JSON.stringify(backup, null, 2)],

      {
        type: 'application/json;charset=utf-8'
      }

    );


    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');


    link.href = url;

    link.download =

      `runa-natura-${savedDraft.document_type}-entwurf.json`;


    document.body.appendChild(link);

    link.click();

    link.remove();


    window.setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  }


// ============================================
// AKTUELLEN ENTWURF NEU LADEN
// ============================================

  function reloadDraft() {

    if (savingRef.current) return;


    if (hasChanges) {

      const confirmed = window.confirm(

        'Ungespeicherte Änderungen können verloren gehen. Sichere deine Eingaben zuerst. Möchtest du den aktuellen Entwurf trotzdem neu laden?'

      );


      if (!confirmed) return;

    }


    window.location.reload();

  }


// ============================================
// EINGABEN VALIDIEREN
// ============================================

  function validateInput(
    input: LegalDraftSaveInput
  ): string | null {

    if (
      !input.title.trim()
      || input.title.trim().length > 280
    ) {

      return 'Bitte gib einen gültigen Dokumenttitel ein.';

    }


    if (
      input.sections.length < 1
      || input.sections.length > 100
    ) {

      return 'Ein Dokument muss zwischen 1 und 100 Abschnitte enthalten.';

    }


    for (const section of input.sections) {

      if (section.title.length > 280) {

        return 'Eine Abschnittsüberschrift darf maximal 280 Zeichen enthalten.';

      }


      if (section.subtitle.length > 500) {

        return 'Ein Untertitel darf maximal 500 Zeichen enthalten.';

      }


      if (section.content.length > 50000) {

        return 'Ein Abschnitt darf maximal 50’000 Zeichen enthalten.';

      }

    }


    const payloadSize = new TextEncoder().encode(

      JSON.stringify(input.sections)

    ).length;


    if (payloadSize > 1000000) {

      return 'Der gesamte Dokumententwurf ist zu gross. Bitte kürze einzelne Abschnitte.';

    }


    return null;

  }


// ============================================
// ENTWURF DAUERHAFT SPEICHERN
// ============================================

  async function saveDraft() {

    if (
      savingRef.current
      || !canSave
    ) {

      return;

    }


    const input: LegalDraftSaveInput = {

      document_type:
        savedDraft.document_type,

      revision_token:
        savedDraft.revision_token,

      title:
        title.trim(),

      sections: sections.map(section => ({

        id: section.id,

        title: section.title,

        subtitle: section.subtitle,

        content: section.content,

        visible: section.visible

      }))

    };


    const validationError =
      validateInput(input);


    if (validationError) {

      setNotice({

        type: 'error',

        text: validationError

      });

      return;

    }


    // Sofortige Sperre gegen Doppelklicks.

    savingRef.current = true;

    setSaving(true);

    setNotice({

      type: 'info',

      text: 'Der Entwurf wird gespeichert …'

    });


    try {

      const result =
        await saveLegalDraftAction(input);


      // Fehler der geschützten Server Action.

      if (!result.success) {

        if (result.code === 'CONFLICT') {

          setConflict(true);

        }


        if (result.code === 'UNAUTHORISED') {

          setAccessDenied(true);

        }


        if (result.code === 'SAVE_FAILED') {

          setUncertain(true);

        }


        setNotice({

          type: 'error',

          text: result.error

        });


        return;

      }


      // Rückgabe zusätzlich kontrollieren.

      const updatedDraft = result.draft;


      if (

        updatedDraft.page_id !== savedDraft.page_id

        || updatedDraft.document_type !==
           savedDraft.document_type

        || !/^[a-f0-9]{64}$/.test(
          updatedDraft.revision_token
        )

      ) {

        setUncertain(true);

        setNotice({

          type: 'error',

          text: 'Der Speicherstatus konnte nicht eindeutig bestätigt werden. Bitte sichere deine Eingaben und lade den Entwurf neu.'

        });

        return;

      }


      // Neuen bestätigten Datenbankstand übernehmen.

      setSavedDraft(updatedDraft);


      // Neue Abschnitts-IDs übernehmen.

      setSections(
        prepareSections(updatedDraft)
      );


      // Gespeicherten Titel übernehmen.

      setTitle(updatedDraft.title);


      setCollapsedSections([]);

      setConflict(false);

      setUncertain(false);


      setNotice({

        type: 'success',

        text: 'Der Entwurf wurde erfolgreich gespeichert. Die veröffentlichte Dokumentversion bleibt unverändert.'

      });


    } catch {

      // Bei einem Netzwerkfehler ist möglicherweise
      // bereits eine Speicherung erfolgt.
      // Deshalb nicht automatisch erneut speichern.

      setUncertain(true);


      setNotice({

        type: 'error',

        text: 'Die Speicherung konnte nicht bestätigt werden. Bitte sichere deine Eingaben und lade den aktuellen Entwurf neu.'

      });


    } finally {

      savingRef.current = false;

      setSaving(false);

    }

  }


// ============================================
// NAVIGATION KONTROLLIEREN
// ============================================

  function allowNavigation(): boolean {

    if (savingRef.current) {

      return false;

    }


    if (!hasChanges) {

      return true;

    }


    return window.confirm(

      'Ungespeicherte Änderungen gehen verloren. Möchtest du trotzdem wechseln?'

    );

  }


// ============================================
// STATUSBEZEICHNUNG
// ============================================

  const statusLabel =

    saving

      ? 'Wird gespeichert …'

      : accessDenied

        ? 'Zugriff verweigert'

        : conflict

          ? 'Bearbeitungskonflikt'

          : uncertain

            ? 'Speicherstatus unklar'

            : hasChanges

              ? 'Ungespeicherte Änderungen'

              : 'Entwurf gespeichert';


// ============================================
// DARSTELLUNG
// ============================================

  return (

    <div

      className={styles.editor}

      aria-busy={saving}

    >


      {/* KOPFBEREICH */}

      <header className={styles.editorHeader}>

        <div>

          <span className={styles.eyebrow}>

            RUNA NATURA · DOKUMENTVERWALTUNG

          </span>

          <h1>{documentLabel}</h1>

          <p>

            Bearbeite und speichere die Inhalte
            deines rechtlichen Dokuments.

          </p>

        </div>


        <span

          className={styles.statusBadge}

          role="status"

        >

          {statusLabel}

        </span>

      </header>


      {/* DOKUMENTNAVIGATION */}

      <nav

        className={styles.documentNavigation}

        aria-label="Dokumentauswahl"

      >

        <Link

          href="/admin/rechtliches/agb"

          className={

            savedDraft.document_type === 'agb'

              ? styles.activeTab

              : styles.inactiveTab

          }

          aria-current={

            savedDraft.document_type === 'agb'

              ? 'page'

              : undefined

          }

          onClick={event => {

            if (

              savedDraft.document_type === 'agb'

              || !allowNavigation()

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

            savedDraft.document_type === 'datenschutz'

              ? styles.activeTab

              : styles.inactiveTab

          }

          aria-current={

            savedDraft.document_type === 'datenschutz'

              ? 'page'

              : undefined

          }

          onClick={event => {

            if (

              savedDraft.document_type === 'datenschutz'

              || !allowNavigation()

            ) {

              event.preventDefault();

            }

          }}

        >

          Datenschutz

        </Link>

      </nav>


      {/* SICHERHEITSHINWEIS */}

      <div className={styles.securityNotice}>

        <strong>

          Geschützter Bearbeitungsbereich

        </strong>

        <p>

          Deine Änderungen werden als Entwurf
          gespeichert und nicht automatisch
          veröffentlicht.

          Die aktuell veröffentlichte
          Dokumentversion bleibt unverändert.

        </p>

      </div>


      {/* KONFLIKT ODER UNKLARER SPEICHERSTATUS */}

      {(conflict || uncertain || accessDenied) && (

        <section

          className={styles.developmentNotice}

          role="alert"

        >

          <strong>

            {accessDenied

              ? 'Keine Speicherberechtigung'

              : conflict

                ? 'Bearbeitungskonflikt erkannt'

                : 'Speicherstatus nicht bestätigt'}

          </strong>


          <p>

            {accessDenied

              ? 'Deine Sitzung oder Berechtigung ist möglicherweise nicht mehr gültig.'

              : conflict

                ? 'Das Dokument wurde seit dem Laden verändert. Deine lokalen Eingaben wurden nicht überschrieben.'

                : 'Es ist momentan nicht eindeutig, ob die Speicherung erfolgreich war.'}

          </p>


          <p>

            Sichere deine lokalen Eingaben,
            bevor du den aktuellen Entwurf neu lädst.

            Ein erneutes Speichern ist vorerst gesperrt.

          </p>


          <div className={styles.actionGrid}>

            <button

              type="button"

              className={styles.secondaryButton}

              onClick={downloadLocalDraft}

              disabled={saving}

            >

              Lokale Eingaben sichern

            </button>


            <button

              type="button"

              className={styles.secondaryButton}

              onClick={reloadDraft}

              disabled={saving}

            >

              Aktuellen Entwurf neu laden

            </button>

          </div>

        </section>

      )}


      {/* STATISTIKEN */}

      <div className={styles.statsGrid}>

        <div className={styles.statCard}>

          <span>Abschnitte</span>

          <strong>{sections.length}</strong>

        </div>


        <div className={styles.statCard}>

          <span>Sichtbare Abschnitte</span>

          <strong>{visibleSections.length}</strong>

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

            {formatDate(savedDraft.updated_at)}

          </strong>

        </div>

      </div>


      {/* DOKUMENTINFORMATIONEN */}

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

          disabled={saving}

          onChange={event => {

            if (savingRef.current) return;

            setTitle(event.target.value);

            clearNotice();

          }}

        />


        <span className={styles.fieldHint}>

          {title.length} / 280 Zeichen

        </span>

      </section>


      {/* DOKUMENTABSCHNITTE */}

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

            disabled={
              saving || sections.length >= 100
            }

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


                  <button

                    type="button"

                    className={styles.iconButton}

                    disabled={saving || index === 0}

                    onClick={() =>
                      moveSection(index, -1)
                    }

                    aria-label="Abschnitt nach oben verschieben"

                    title="Nach oben"

                  >

                    ↑

                  </button>


                  <button

                    type="button"

                    className={styles.iconButton}

                    disabled={

                      saving

                      || index === sections.length - 1

                    }

                    onClick={() =>
                      moveSection(index, 1)
                    }

                    aria-label="Abschnitt nach unten verschieben"

                    title="Nach unten"

                  >

                    ↓

                  </button>


                  <button

                    type="button"

                    className={styles.iconButton}

                    onClick={() =>
                      toggleSection(section.localKey)
                    }

                    disabled={saving}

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


                  <button

                    type="button"

                    className={styles.deleteButton}

                    disabled={

                      saving || sections.length <= 1

                    }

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

                      disabled={saving}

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

                      disabled={saving}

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


                  {/* TEXTEDITOR */}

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

                      disabled={saving}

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

                      disabled={saving}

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

          disabled={

            saving || sections.length >= 100

          }

        >

          + Weiteren Abschnitt hinzufügen

        </button>

      </section>


      {/* STATUSMELDUNGEN */}

      {notice && (

        <div

          className={

            notice.type === 'error'

              ? styles.developmentNotice

              : styles.notice

          }

          role={

            notice.type === 'error'

              ? 'alert'

              : 'status'

          }

        >

          <strong>

            {notice.type === 'success'

              ? 'Erfolgreich gespeichert'

              : notice.type === 'error'

                ? 'Hinweis zur Speicherung'

                : 'Information'}

          </strong>


          <p>{notice.text}</p>

        </div>

      )}


      {/* GESAMTE DOKUMENTVORSCHAU */}

      {showPreview && (

        <section

          className={styles.preview}

          aria-labelledby="preview-heading"

        >

          <div className={styles.previewHeader}>

            <span className={styles.eyebrow}>

              ENTWURFSVORSCHAU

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


      {/* DOKUMENTAKTIONEN */}

      <section className={styles.actionPanel}>

        <div>

          <h2>Dokumentaktionen</h2>

          <p>

            Speichere deine Änderungen dauerhaft
            als geschützten Entwurf.

            Eine Veröffentlichung erfolgt dadurch nicht.

          </p>

        </div>


        <div className={styles.actionGrid}>


          {/* ENTWURF SPEICHERN */}

          <button

            type="button"

            className={styles.primaryButton}

            disabled={!canSave}

            onClick={saveDraft}

          >

            {saving

              ? 'Wird gespeichert …'

              : 'Entwurf speichern'}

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

            disabled={saving || !hasChanges}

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


          {/* LOKALE SICHERUNG */}

          <button

            type="button"

            className={styles.secondaryButton}

            onClick={downloadLocalDraft}

            disabled={saving}

          >

            Entwurf lokal sichern

          </button>


          {/* NEU LADEN */}

          <button

            type="button"

            className={styles.secondaryButton}

            onClick={reloadDraft}

            disabled={saving}

          >

            Entwurf neu laden

          </button>

        </div>


        {/* VERÖFFENTLICHUNGSHINWEIS */}

        <div className={styles.securityNotice}

          style={{ marginTop: 20 }}

        >

          <strong>

            Speicherung und Veröffentlichung getrennt

          </strong>

          <p>

            Gespeicherte Änderungen sind nur
            im geschützten Bearbeitungsbereich
            verfügbar.

            Die öffentliche Webseite und die
            archivierten Dokumentversionen
            werden durch das Speichern
            nicht aktualisiert.

          </p>

        </div>

      </section>


      {/* FOOTER */}

      <footer className={styles.editorFooter}>

        <Link

          href="/admin/rechtliches"

          className={styles.secondaryButton}

          onClick={event => {

            if (!allowNavigation()) {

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
