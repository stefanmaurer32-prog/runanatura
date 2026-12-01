
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import Newsletter from '../newsletter';

export const dynamic = 'force-dynamic';

type Section = {
  id?: string;
  section_key: string;
  section_type?: string;
  title?: string | null;
  subtitle?: string | null;
  content?: string | null;
  image_url?: string | null;
  button_text?: string | null;
  button_url?: string | null;
  sort_order?: number;
  visible?: boolean;
};

const workshops = [
['Blütenzauber Workshop', 'bluten'],
['Waldzauber Workshop', 'wald'],
@@ -10,199 +28,538 @@ const workshops = [
['Sommerzauber Workshop', 'bluten']
];

const heading = (title: string, sub: string) => (
  <div className="heading">
    <h1>{title}</h1>
    <p>{sub}</p>
    <span>──── ♡ ────</span>
  </div>
);
/* =====================================
   STANDARDINHALTE
===================================== */

const defaults: Record<string, Section[]> = {
  naturatelier: [
    {
      section_key: 'heading',
      title: 'Naturatelier',
      subtitle: 'Zurück zu dir durch Natur, Sinne & Erleben.'
    },
    {
      section_key: 'atelier-room',
      image_url: '/images/atelier-room.png'
    },
    {
      section_key: 'intro',
      content: 'Das Naturatelier ist ein liebevoll gestalteter Raum für Naturworkshops. Hier darfst du ankommen, entdecken und die Natur mit allen Sinnen erleben.'
    },
    ...workshops.map(([name, img], i) => ({
      section_key: 'workshop-' + i,
      title: name,
      image_url: '/images/' + img + '.png',
      button_url: '/workshop-' + i
    }))
  ],

  wegbegleitung: [
    {
      section_key: 'heading',
      title: 'Wegbegleitung',
      subtitle: 'Zurück zu dir auf deinem Weg.'
    },
    {
      section_key: 'vorstellung',
      title: 'Stell dir vor …',
      content: 'Du wachst morgens auf und freust dich auf dein Leben. Du triffst Entscheidungen, weil sie sich für dich richtig anfühlen. Du nimmst deine Wünsche ernst.'
    },
    {
      section_key: 'lebensgefuehl',
      title: 'Ein Lebensgefühl, nach dem du dich sehnst?',
      content: 'Du möchtest dich frei fühlen. Du möchtest mehr Leichtigkeit, Freude und Lebendigkeit in deinem Alltag.'
    },
    {
      section_key: 'begleitung',
      title: 'Wie ich dich begleite',
      content: 'Ich bin an deiner Seite, wenn du dir mehr Klarheit, Verbundenheit und innere Stärke wünschst. In einem geschützten, achtsamen Rahmen schauen wir gemeinsam hin.'
    },
    {
      section_key: 'philosophie',
      title: 'Meine Philosophie',
      content: 'Ich glaube daran, dass in jeder Frau bereits alles da ist, was sie für ihren Weg braucht. In deinem Tempo und auf deine Weise.'
    },
    {
      section_key: 'methode',
      title: 'Meine Methode – dein Weg zurück zu dir',
      image_url: '/images/method.png'
    },
    {
      section_key: 'wegbegleiter',
      title: 'Was dich auf deinem Weg begleitet',
      image_url: '/images/flower.png'
    },
    {
      section_key: 'begleitungsraum',
      title: 'Ein Raum für dich.',
      content: 'Vor Ort in Lostorf oder online.',
      image_url: '/images/room.png'
    },
    {
      section_key: 'kennenlernen',
      title: 'Vielleicht beginnt genau hier dein Weg zurück zu dir.',
      content: 'Kostenlos und unverbindlich.',
      button_text: 'Kennenlerngespräch vereinbaren →',
      button_url: '/kontakt'
    }
  ],

  'seelenschwestern-kreis': [
    {
      section_key: 'heading',
      title: 'Seelenschwestern-Kreis',
      subtitle: 'Gemeinsam verbunden. Jede auf ihrem eigenen Weg.'
    },
    {
      section_key: 'circle-room',
      image_url: '/images/circle-room.png'
    },
    {
      section_key: 'offenheit',
      title: 'Offenheit, die verbindet.',
      content: 'Im Seelenschwestern-Kreis begegnen sich Frauen, die sich nach echter Verbindung, Offenheit und einem Ort sehnen, an dem sie ganz sie selbst sein können.\n\nEin vertrauensvoller Raum für ehrlichen Austausch, wohltuende Begegnungen und gemeinsame Erfahrungen.'
    },
    {
      section_key: 'stimme',
      title: 'Hier hat deine Stimme Raum. Und auch deine Stille.',
      image_url: '/images/symbol.png'
    },
    {
      section_key: 'interesse',
      content: 'Coming soon – Termine folgen.',
      button_text: 'Interesse anmelden →',
      button_url: '/kontakt'
    }
  ],

  'ueber-runa-natura': [
    {
      section_key: 'heading',
      title: 'Über Runa Natura',
      subtitle: 'Zurück zu dir.'
    },
    {
      section_key: 'vorstellung',
      title: 'Natur, Sinne und Erleben.',
      content: 'Drei Wege – ein Herzensraum.\n\nDie persönliche Vorstellung, Entstehungsgeschichte und Qualifikationen werden mit den Originaltexten ergänzt.'
    }
  ],

  kontakt: [
    {
      section_key: 'heading',
      title: 'Kontakt',
      subtitle: 'Ein Raum für deine Fragen.'
    },
    {
      section_key: 'kontaktinformationen',
      content: 'Wegbegleitung vor Ort in Lostorf oder online.\n\nKontaktdaten und das geschützte Anfrageformular werden vor Veröffentlichung eingerichtet.'
    }
  ],

  newsletter: [
    {
      section_key: 'heading',
      title: 'Newsletter',
      subtitle: 'Mein Geschenk für dich'
    }
  ]
};

/* =====================================
   SICHERE URLS
===================================== */

function safeUrl(value?: string | null): string | null {
  if (!value) return null;

  const url = value.trim();

  if (/[\u0000-\u001F\u007F\\]/.test(url)) {
    return null;
  }

  if (url.startsWith('/') && !url.startsWith('//')) {
    return url;
  }

export default async function Page({
  try {
    const parsed = new URL(url);

    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:'
    ) {
      return url;
    }
  } catch {
    return null;
  }

  return null;
}

/* =====================================
   CMS INHALTE LADEN
===================================== */

async function getPublishedPage(slug: string) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) return null;

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: 'no-store'
          })
      }
    });

    const { data, error } = await supabase
      .from('cms_published_pages')
      .select('snapshot')
      .eq('slug', slug)
      .maybeSingle();

    if (error) {
      console.error('CMS:', error.message);
      return null;
    }

    if (!data || !Array.isArray(data.snapshot?.sections)) {
      return null;
    }

    return {
      title: data.snapshot.title as string,
      sections: (data.snapshot.sections as Section[])
        .filter(s => s.visible !== false)
        .sort(
          (a, b) =>
            (a.sort_order ?? 0) - (b.sort_order ?? 0)
        )
    };

  } catch (error) {
    console.error('CMS Fehler:', error);
    return null;
  }
}

/* =====================================
   SEO
===================================== */

export async function generateMetadata({
params
}: {
params: Promise<{ slug: string }>
}) {

const { slug } = await params;

  /* =====================================
     NATURATELIER
  ===================================== */
  const page = await getPublishedPage(slug);

  if (slug === 'naturatelier') {
    return (
      <>
        {heading(
          'Naturatelier',
          'Zurück zu dir durch Natur, Sinne & Erleben.'
        )}
  const title =
    page?.title ||
    defaults[slug]?.[0]?.title ||
    (/^workshop-[0-4]$/.test(slug)
      ? workshops[Number(slug.slice(-1))][0]
      : slug);

        <img
          className="widephoto"
          src="/images/atelier-room.png"
          alt="Naturatelier"
        />
  return {
    title: `${title} | RUNA NATURA`
  };
}

/* =====================================
   DARSTELLUNG
===================================== */

function Heading({ section }: { section?: Section }) {
  if (!section) return null;

  return (
    <div className="heading">
      <h1>{section.title}</h1>
      <p>{section.subtitle}</p>
      <span>──── ♡ ────</span>
    </div>
  );
}

        <p className="intro">
          Das Naturatelier ist ein liebevoll
          gestalteter Raum für Naturworkshops.
          Hier darfst du ankommen, entdecken
          und die Natur mit allen Sinnen erleben.
function Paragraphs({
  content
}: {
  content?: string | null
}) {
  if (!content) return null;

  return (
    <>
      {content.split(/\n\s*\n/).map((text, i) => (
        <p key={i} style={{ whiteSpace: 'pre-line' }}>
          {text}
</p>
      ))}
    </>
  );
}

        <section className="workshops">
function Photo({
  section,
  className,
  alt
}: {
  section?: Section;
  className: string;
  alt?: string;
}) {
  const src = safeUrl(section?.image_url);

          {workshops.map(([name, img], i) => (
            <Link
              className="workshop"
              key={name}
              href={'/workshop-' + i}
            >
  if (!src) return null;

              <img
                src={'/images/' + img + '.png'}
                alt=""
              />
  return (
    <img
      className={className}
      src={src}
      alt={section?.title || alt || ''}
    />
  );
}

              <h2>{name}</h2>
function Action({ section }: { section?: Section }) {
  const href = safeUrl(section?.button_url);

            </Link>
          ))}
  if (!href || !section?.button_text) return null;

        </section>
  return (
    <Link className="btn" href={href}>
      {section.button_text}
    </Link>
  );
}

function GenericSection({ section }: { section: Section }) {
  if (section.section_type === 'hero') {
    return (
      <>
        <Heading section={section} />
        <Photo section={section} className="widephoto" />
        <Paragraphs content={section.content} />
        <Action section={section} />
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
  return (
    <section className="intro">
      {section.title && <h2>{section.title}</h2>}
      {section.subtitle && <p>{section.subtitle}</p>}

        <section className="two">
      <Photo section={section} className="feature" />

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
      <Paragraphs content={section.content} />

          <article>
            <h2>
              Ein Lebensgefühl, nach dem
              du dich sehnst?
            </h2>
      <Action section={section} />
    </section>
  );
}

            <p>
              Du möchtest dich frei fühlen.
              Du möchtest mehr Leichtigkeit,
              Freude und Lebendigkeit
              in deinem Alltag.
            </p>
          </article>
/* =====================================
   ÖFFENTLICHE UNTERSEITEN
===================================== */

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
export default async function Page({
  params
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params;

          <article>
            <h2>Meine Philosophie</h2>

            <p>
              Ich glaube daran, dass in jeder
              Frau bereits alles da ist,
              was sie für ihren Weg braucht.
              In deinem Tempo und auf deine Weise.
            </p>
          </article>
  const published = await getPublishedPage(slug);

        </section>
  const sections =
    published?.sections || defaults[slug] || [];

        <h2 className="center">
          Meine Methode – dein Weg zurück zu dir
        </h2>
  const get = (key: string) =>
    sections.find(s => s.section_key === key);

        <img
          className="widephoto method"
          src="/images/method.png"
          alt="Wieder spüren, Entwirrung und Klarheit, Vertrauen und Hingabe, Grenzen wahren, den eigenen Weg gehen, in deine Blüte kommen"
  const extras = (keys: string[]) =>
    sections
      .filter(s => !keys.includes(s.section_key))
      .map(s => (
        <GenericSection
          key={s.id || s.section_key}
          section={s}
/>
      ));

        <section className="two">

          <article>
  /* =====================================
     NATURATELIER
  ===================================== */

            <h2>
              Was dich auf deinem Weg begleitet
            </h2>
  if (slug === 'naturatelier') {
    return (
      <>
        <Heading section={get('heading')} />

            <img
              className="feature"
              src="/images/flower.png"
              alt="Wegbegleitung, Natur, Atem und Duft"
            />
        <Photo
          section={get('atelier-room')}
          className="widephoto"
          alt="Naturatelier"
        />

          </article>
        {get('intro') && (
          <div className="intro">
            <Paragraphs content={get('intro')?.content} />
          </div>
        )}

          <article>
        <section className="workshops">
          {sections
            .filter(s => /^workshop-[0-4]$/.test(s.section_key))
            .map(s => {
              const href = safeUrl(s.button_url);

              const card = (
                <>
                  <Photo section={s} className="" />
                  <h2>{s.title}</h2>
                </>
              );

              return href ? (
                <Link
                  className="workshop"
                  key={s.section_key}
                  href={href}
                >
                  {card}
                </Link>
              ) : (
                <article
                  className="workshop"
                  key={s.section_key}
                >
                  {card}
                </article>
              );
            })}
        </section>

            <img
              className="feature"
              src="/images/room.png"
              alt="Begleitungsraum"
            />
        {extras([
          'heading',
          'atelier-room',
          'intro',
          'workshop-0',
          'workshop-1',
          'workshop-2',
          'workshop-3',
          'workshop-4'
        ])}
      </>
    );
  }

            <h2>Ein Raum für dich.</h2>
  /* =====================================
     WEGBEGLEITUNG
  ===================================== */

            <p>
              Vor Ort in Lostorf oder online.
            </p>
  if (slug === 'wegbegleitung') {
    const textKeys = [
      'vorstellung',
      'lebensgefuehl',
      'begleitung',
      'philosophie'
    ];

    const methode = get('methode');
    const begleiter = get('wegbegleiter');
    const raum = get('begleitungsraum');
    const kennenlernen = get('kennenlernen');

          </article>
    return (
      <>
        <Heading section={get('heading')} />

        <section className="two">
          {sections
            .filter(s => textKeys.includes(s.section_key))
            .map(s => (
              <article key={s.section_key}>
                <h2>{s.title}</h2>
                <Paragraphs content={s.content} />
              </article>
            ))}
</section>

        <div className="center">
        {methode && (
          <>
            <h2 className="center">
              {methode.title}
            </h2>

          <h2>
            Vielleicht beginnt genau hier
            dein Weg zurück zu dir.
          </h2>
            <Photo
              section={methode}
              className="widephoto method"
              alt="Wieder spüren, Entwirrung und Klarheit, Vertrauen und Hingabe, Grenzen wahren, den eigenen Weg gehen, in deine Blüte kommen"
            />
          </>
        )}

          <Link
            className="btn"
            href="/kontakt"
          >
            Kennenlerngespräch vereinbaren →
          </Link>
        <section className="two">

          <p>Kostenlos und unverbindlich.</p>
          {begleiter && (
            <article>
              <h2>{begleiter.title}</h2>
              <Photo
                section={begleiter}
                className="feature"
              />
              <Paragraphs content={begleiter.content} />
            </article>
          )}

          {raum && (
            <article>
              <Photo
                section={raum}
                className="feature"
              />
              <h2>{raum.title}</h2>
              <Paragraphs content={raum.content} />
            </article>
          )}

        </section>

        </div>
        {kennenlernen && (
          <div className="center">
            <h2>{kennenlernen.title}</h2>
            <Action section={kennenlernen} />
            <Paragraphs content={kennenlernen.content} />
          </div>
        )}

        {extras([
          'heading',
          ...textKeys,
          'methode',
          'wegbegleiter',
          'begleitungsraum',
          'kennenlernen'
        ])}
</>
);
}
@@ -212,163 +569,147 @@ export default async function Page({
 ===================================== */

if (slug === 'seelenschwestern-kreis') {
    const offenheit = get('offenheit');
    const stimme = get('stimme');
    const interesse = get('interesse');

return (
<>
        {heading(
          'Seelenschwestern-Kreis',
          'Gemeinsam verbunden. Jede auf ihrem eigenen Weg.'
        )}
        <Heading section={get('heading')} />

<section className="two">

          <img
          <Photo
            section={get('circle-room')}
className="feature"
            src="/images/circle-room.png"
            alt="Frauenkreis im Naturatelier – Bildvorlage"
            alt="Frauenkreis im Naturatelier"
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
            {offenheit && (
              <>
                <h2>{offenheit.title}</h2>
                <Paragraphs content={offenheit.content} />
              </>
            )}

            {stimme && (
              <>
                <h3>{stimme.title}</h3>
                <Photo
                  section={stimme}
                  className="symbol"
                />
                <Paragraphs content={stimme.content} />
              </>
            )}

            {interesse && (
              <>
                <Paragraphs content={interesse.content} />
                <Action section={interesse} />
              </>
            )}

</article>

</section>

        {extras([
          'heading',
          'circle-room',
          'offenheit',
          'stimme',
          'interesse'
        ])}
</>
);
}

/* =====================================
     ÜBER RUNA NATURA
     ÜBER RUNA NATURA UND KONTAKT
 ===================================== */

  if (slug === 'ueber-runa-natura') {
  if (
    slug === 'ueber-runa-natura' ||
    slug === 'kontakt'
  ) {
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

        <Heading section={get('heading')} />

        {sections
          .filter(s => s.section_key !== 'heading')
          .map(s => (
            <GenericSection
              key={s.id || s.section_key}
              section={s}
            />
          ))}
</>
);
}

/* =====================================
     KONTAKT
     NEWSLETTER
 ===================================== */

  if (slug === 'kontakt') {
  if (slug === 'newsletter') {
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
        <Heading section={get('heading')} />

        </section>
        {extras(['heading'])}

        <Newsletter />
</>
);
}

/* =====================================
     NEWSLETTER
     NEUE CMS WEBSEITEN
 ===================================== */

  if (slug === 'newsletter') {
  if (published) {
return (
<>
        {heading(
          'Newsletter',
          'Mein Geschenk für dich'
        {!sections.some(s => s.section_type === 'hero') && (
          <Heading
            section={{
              section_key: 'page-title',
              title: published.title
            }}
          />
)}

        <Newsletter />

        {sections.map(s => (
          <GenericSection
            key={s.id || s.section_key}
            section={s}
          />
        ))}
</>
);
}

/* =====================================
     WORKSHOP-DETAILSEITEN
     WORKSHOP DETAILSEITEN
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
        <Heading
          section={{
            section_key: 'heading',
            title: name,
            subtitle: 'Natur mit allen Sinnen erleben.'
          }}
        />

<img
className="detail"
@@ -392,14 +733,9 @@ export default async function Page({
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
