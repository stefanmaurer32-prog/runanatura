import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import {
  getLegalDocumentDraft
} from '../../../../lib/admin-legal-drafts';

import {
  isLegalDocumentType
} from '../../../../lib/legal-documents';

import LegalDocumentEditor from './LegalDocumentEditor';

import styles from './editor.module.css';


export const dynamic = 'force-dynamic';

export const revalidate = 0;


export const metadata: Metadata = {

  title: 'Dokumenteditor | RUNA NATURA',

  robots: {

    index: false,

    follow: false

  }

};


type PageProps = {

  params: Promise<{

    documentType: string;

  }>;

  searchParams: Promise<{ vorschau?: string | string[] }>;

};


export default async function LegalDocumentEditorPage({

  params,
  searchParams

}: PageProps) {

  const [{ documentType }, { vorschau }] = await Promise.all([params, searchParams]);


  if (!isLegalDocumentType(documentType)) {

    notFound();

  }


  const result = await getLegalDocumentDraft(

    documentType

  );


  if (!result.success) {

    return (

      <main className={styles.messagePage}>

        <div className={styles.messageCard}>

          <span className={styles.eyebrow}>

            RUNA NATURA · ADMINISTRATION

          </span>

          <h1>

            {result.code === 'UNAUTHORISED'

              ? 'Zugriff nicht möglich'

              : 'Dokument nicht verfügbar'}

          </h1>

          <p>{result.error}</p>

          <Link

            href="/admin/rechtliches"

            className={styles.primaryButton}

          >

            Zur Dokumentenverwaltung

          </Link>

        </div>

      </main>

    );

  }


  const draft = result.draft;


  return (

    <main className={styles.editorPage}>

      <nav

        className={styles.breadcrumb}

        aria-label="Brotkrumennavigation"

      >

        <Link href="/admin">

          Administration

        </Link>

        <span aria-hidden="true">/</span>

        <Link href="/admin/rechtliches">

          Rechtliches

        </Link>

        <span aria-hidden="true">/</span>

        <span>

          {documentType === 'agb'

            ? 'AGB bearbeiten'

            : 'Datenschutz bearbeiten'}

        </span>

      </nav>


      <LegalDocumentEditor

        key={`${draft.page_id}:${vorschau === '1'}`}

        initialDraft={draft}
        initialPreviewOpen={vorschau === '1'}

      />

    </main>

  );

}
