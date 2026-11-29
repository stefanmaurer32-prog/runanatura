import Link from 'next/link';
import { notFound } from 'next/navigation';
import Newsletter from '../newsletter';

const workshops = [
  ['Blütenzauber Workshop', 'bluten'],
  ['Waldzauber Workshop', 'wald'],
  ['Naturkraft Workshop', 'kraft'],
  ['Offenes Naturatelier', 'atelier'],
  ['Sommerzauber Workshop', 'bluten']
];

const heading = (title: string, sub: string) => (
  <div className="heading">
    <h1>{title}</h1>
    <p>{sub}</p>
    <span>──── ♡ ────</span>
  </div>
);

export default async function Page({
  params
}: {
  params: Promise<{ slug: string }>
}) {

  const { slug } = await params;

  /* =====================================
     NATURATELIER
  ===================================== */

  if (slug === 'naturatelier') {
    return (
      <>
        {heading(
          'Naturatelier',
          'Zurück zu dir durch Natur, Sinne & Erleben.'
        )}

        <img
          className="widephoto"
          src="/images/atelier-room.png"
          alt="Naturatelier"
        />

        <p className="intro">
          Das Naturatelier ist ein liebevoll
          gestalteter Raum für Naturworkshops.
          Hier darfst du ankommen, entdecken
          und die Natur mit allen Sinnen erleben.
        </p>

        <section className="workshops">

          {workshops.map(([name, img], i) => (
            <Link
              className="workshop"
              key={name}
              href={'/workshop-' + i}
            >

              <img
                src={'/images/' + img + '.png'}
                alt=""
              />

              <h2>{name}</h2>

            </Link>
          ))}

        </section>
      </>
    );
  }

  /* =====================================
     WEGBEGLEITUNG
  ===================================== */

  if (slug === 'wegbegleitung') {
    return (
      <>
        {heading(
          'Wegbegleitung',
          'Zurück zu dir auf deinem Weg.'
        )}

        <section className="two">

          <article>
            <h2>Stell dir vor …</h2>

            <p>
              Du wachst morgens auf und freust
              dich auf dein Leben. Du triffst
              Entscheidungen, weil sie sich
              für dich richtig anfühlen.
              Du nimmst deine Wünsche ernst.
            </p>
          </article>

          <article>
            <h2>
              Ein Lebensgefühl, nach dem
              du dich sehnst?
            </h2>

            <p>
              Du möchtest dich frei fühlen.
              Du möchtest mehr Leichtigkeit,
              Freude und Lebendigkeit
              in deinem Alltag.
            </p>
          </article>

          <article>
            <h2>Wie ich dich begleite</h2>

            <p>
              Ich bin an deiner Seite,
              wenn du dir mehr Klarheit,
              Verbundenheit und innere Stärke
              wünschst. In einem geschützten,
              achtsamen Rahmen schauen wir
              gemeinsam hin.
            </p>
          </article>

          <article>
            <h2>Meine Philosophie</h2>

            <p>
              Ich glaube daran, dass in jeder
              Frau bereits alles da ist,
              was sie für ihren Weg braucht.
              In deinem Tempo und auf deine Weise.
            </p>
          </article>

        </section>

        <h2 className="center">
          Meine Methode – dein Weg zurück zu dir
        </h2>

        <img
          className="widephoto method"
          src="/images/method.png"
          alt="Wieder spüren, Entwirrung und Klarheit, Vertrauen und Hingabe, Grenzen wahren, den eigenen Weg gehen, in deine Blüte kommen"
        />

        <section className="two">

          <article>

            <h2>
              Was dich auf deinem Weg begleitet
            </h2>

            <img
              className="feature"
              src="/images/flower.png"
              alt="Wegbegleitung, Natur, Atem und Duft"
            />

          </article>

          <article>

            <img
              className="feature"
              src="/images/room.png"
              alt="Begleitungsraum"
            />

            <h2>Ein Raum für dich.</h2>

            <p>
              Vor Ort in Lostorf oder online.
            </p>

          </article>

        </section>

        <div className="center">

          <h2>
            Vielleicht beginnt genau hier
            dein Weg zurück zu dir.
          </h2>

          <Link
            className="btn"
            href="/kontakt"
          >
            Kennenlerngespräch vereinbaren →
          </Link>

          <p>Kostenlos und unverbindlich.</p>

        </div>

      </>
    );
  }

  /* =====================================
     SEELENSCHWESTERN-KREIS
  ===================================== */

  if (slug === 'seelenschwestern-kreis') {
    return (
      <>
        {heading(
          'Seelenschwestern-Kreis',
          'Gemeinsam verbunden. Jede auf ihrem eigenen Weg.'
        )}

        <section className="two">

          <img
            className="feature"
            src="/images/circle-room.png"
            alt="Frauenkreis im Naturatelier – Bildvorlage"
          />

          <article>

            <h2>Offenheit, die verbindet.</h2>

            <p>
              Im Seelenschwestern-Kreis begegnen
              sich Frauen, die sich nach echter
              Verbindung, Offenheit und einem
              Ort sehnen, an dem sie ganz
              sie selbst sein können.
            </p>

            <p>
              Ein vertrauensvoller Raum für
              ehrlichen Austausch, wohltuende
              Begegnungen und gemeinsame
              Erfahrungen.
            </p>

            <h3>
              Hier hat deine Stimme Raum.
              Und auch deine Stille.
            </h3>

            <img
              className="symbol"
              src="/images/symbol.png"
              alt="Offenheit – Authentizität – Verbundenheit"
            />

            <p>Coming soon – Termine folgen.</p>

            <Link
              className="btn"
              href="/kontakt"
            >
              Interesse anmelden →
            </Link>

          </article>

        </section>

      </>
    );
  }

  /* =====================================
     ÜBER RUNA NATURA
  ===================================== */

  if (slug === 'ueber-runa-natura') {
    return (
      <>
        {heading(
          'Über Runa Natura',
          'Zurück zu dir.'
        )}

        <section className="intro">

          <h2>Natur, Sinne und Erleben.</h2>

          <p>Drei Wege – ein Herzensraum.</p>

          <p>
            Die persönliche Vorstellung,
            Entstehungsgeschichte und
            Qualifikationen werden mit
            den Originaltexten ergänzt.
          </p>

        </section>

      </>
    );
  }

  /* =====================================
     KONTAKT
  ===================================== */

  if (slug === 'kontakt') {
    return (
      <>
        {heading(
          'Kontakt',
          'Ein Raum für deine Fragen.'
        )}

        <section className="intro">

          <p>
            Wegbegleitung vor Ort in Lostorf
            oder online.
          </p>

          <p>
            Kontaktdaten und das geschützte
            Anfrageformular werden vor
            Veröffentlichung eingerichtet.
          </p>

        </section>

      </>
    );
  }

  /* =====================================
     NEWSLETTER
  ===================================== */

  if (slug === 'newsletter') {
    return (
      <>
        {heading(
          'Newsletter',
          'Mein Geschenk für dich'
        )}

        <Newsletter />

      </>
    );
  }

  /* =====================================
     WORKSHOP-DETAILSEITEN
  ===================================== */

  if (/^workshop-[0-4]$/.test(slug)) {

    const [name, img] =
      workshops[Number(slug.slice(-1))];

    return (
      <>
        {heading(
          name,
          'Natur mit allen Sinnen erleben.'
        )}

        <img
          className="detail"
          src={'/images/' + img + '.png'}
          alt={name}
        />

        <section className="intro">

          <p>
            Beschreibung, Datum, Uhrzeit,
            Ort, Preis und verfügbare
            Plätze folgen.
          </p>

          <Link
            className="btn"
            href="/naturatelier"
          >
            Zurück zu den Workshops
          </Link>

        </section>

      </>
    );
  }

  /* =====================================
     SEITE NICHT GEFUNDEN
  ===================================== */

  notFound();
}
