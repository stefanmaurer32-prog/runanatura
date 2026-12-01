
'use client';

import Link from 'next/link';

import styles from './angebote.module.css';


export default function AngeboteError({

  reset

}: {

  error: Error & { digest?: string };

  reset: () => void;

}) {

  return (

    <section className={styles.wrapper}>

      <div className={styles.empty}>

        <h1>Momentan nicht verfügbar</h1>

        <p>

          Unsere Angebote können gerade
          nicht geladen werden.

          Bitte versuche es erneut.

        </p>

        <button

          type="button"

          onClick={() => reset()}

          className={styles.button}

        >

          Erneut versuchen

        </button>

        <p>

          <Link

            href="/"

            className={styles.back}

          >

            Zurück zur Startseite

          </Link>

        </p>

      </div>

    </section>

  );

}
