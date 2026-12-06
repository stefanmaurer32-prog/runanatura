import Link from 'next/link';
import { isCompassLink, readCompassAlignment } from '../../lib/compass-alignment';
import PrivacyRequestEntry, { hasPrivacyRequestLink, PrivacyRequestText } from '../../components/PrivacyRequestEntry';
import CmsFaqReference from '../../components/CmsFaqReference';
import { safeCmsUrl as safeUrl } from '../../lib/safe-cms-url';
import CmsFaq from '../../components/CmsFaq';
import CmsFaqSearch from '../../components/CmsFaqSearch';
import { notFound } from 'next/navigation';
import { canonicalAlternates, publishedCmsPath } from '../../lib/site-sitemap';
import { cmsPageMetadata } from '../../lib/cms-page-seo';
import { getPublishedCmsSnapshot } from '../../lib/published-cms-snapshot';
import Newsletter from '../newsletter';
import { websiteWorkshopIndex } from '../../lib/website-page-slug';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ slug: string }>;
};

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
  settings?: { compassAlignment?: unknown } | null;
  sort_order?: number;
  visible?: boolean;
};

// ============================================
// WORKSHOPS
// ============================================

const workshops = [
  ['Blütenzauber Workshop', 'bluten'],
  ['Waldzauber Workshop', 'wald'],
  ['Naturkraft Workshop', 'kraft'],
  ['Offenes Naturatelier', 'atelier'],
  ['Sommerzauber Workshop', 'bluten']
];

// ============================================
// STANDARDINHALTE
// ============================================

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

// ============================================
// SICHERE URLS
// ============================================

// ============================================
// CMS INHALTE AUS SUPABASE LADEN
// ============================================

async function getPublishedPage(slug: string) {
  const snapshot = await getPublishedCmsSnapshot(slug);
  if (!snapshot) return null;

  return {
    title: typeof snapshot.title === 'string' ? snapshot.title : null,
    snapshot,
    sections: (snapshot.sections as Section[])
      .filter(section => section && section.visible !== false)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  };
}

// ============================================
// SEO
// ============================================

export async function generateMetadata({
  params
}: PageProps) {

  const { slug } = await params;

  const page =
    await getPublishedPage(slug);

  const title =

    page?.title ||

    defaults[slug]?.[0]?.title ||

    (
      /^workshop-[0-4]$/.test(slug)

        ? workshops[
            Number(slug.slice(-1))
          ][0]

        : slug
    );

  return {
    ...cmsPageMetadata(page?.snapshot, `${title} | RUNA NATURA`),
    alternates: canonicalAlternates(page ? publishedCmsPath(slug) : null)
  };

}

// ============================================
// ÜBERSCHRIFT
// ============================================

function Heading({
  section
}: {
  section?: Section;
}) {

  if (!section) return null;

  return (

    <div className="heading">

      <h1>{section.title}</h1>

      {section.subtitle && (
        <p>{section.subtitle}</p>
      )}

      <span>──── ♡ ────</span>

    </div>

  );

}

// ============================================
// TEXTABSCHNITTE
// ============================================

function Paragraphs({
  content
}: {
  content?: string | null;
}) {

  if (!content) return null;

  return (

    <>

      {content

        .split(/\n\s*\n/)

        .map((text, i) => (

          <p
            key={i}
            style={{
              whiteSpace: 'pre-line'
            }}
          >

            {text}

          </p>

        ))}

    </>

  );

}

// ============================================
// BILDER
// ============================================

function Photo({
  section,
  className,
  alt
}: {
  section?: Section;
  className: string;
  alt?: string;
}) {

  const src =
    safeUrl(section?.image_url);

  if (!src) return null;

  return (

    <img

      className={className}

      src={src}

      alt={
        section?.title ||
        alt ||
        ''
      }

    />

  );

}

// ============================================
// BUTTONS
// ============================================

function Action({
  section
}: {
  section?: Section;
}) {

  const href =
    safeUrl(section?.button_url);

  if (
    !href ||
    !section?.button_text
  ) {
    return null;
  }

  return (

    <Link
      className="btn"
      href={href}
    >

      {section.button_text}

    </Link>

  );

}

// ============================================
// ALLGEMEINE CMS ABSCHNITTE
// ============================================

function GenericSection({
  section, privacy = false
}: {
  section: Section;
  privacy?: boolean;
}) {

  if (section.section_type === 'faq-reference') return <CmsFaqReference reference={section.content} />;

  if (section.section_type === 'faq') {
    return <CmsFaq id={section.id ? `frage-${section.id}` : undefined} question={section.title} answer={section.content}>
      <Action section={section} />
    </CmsFaq>;
  }

  if (
    section.section_type === 'hero'
  ) {

    return (

      <>

        <Heading section={section} />

        <Photo
          section={section}
          className="widephoto"
        />

        <Paragraphs
          content={section.content}
        />

        <Action section={section} />

      </>

    );

  }

  return (

    <section className="intro" style={{ textAlign: section.section_type === 'cta' && isCompassLink(section.button_url)
      ? readCompassAlignment(section.settings?.compassAlignment) : undefined }}>

      {section.title && (
        <h2>{section.title}</h2>
      )}

      {section.subtitle && (
        <p>{section.subtitle}</p>
      )}

      <Photo
        section={section}
        className="feature"
      />

      {privacy && section.content && hasPrivacyRequestLink(section.content)
        ? <p style={{ whiteSpace: 'pre-line' }}><PrivacyRequestText content={section.content} /></p>
        : <Paragraphs content={section.content} />}

      <Action section={section} />

    </section>

  );

}

// ============================================
// HAUPTSEITE
// NEXT.JS 15 APP ROUTER
// ============================================

export default async function Page({
  params
}: PageProps) {

  const { slug } = await params;

  const published =
    await getPublishedPage(slug);

  const sections =

    published?.sections ||

    defaults[slug] ||

    [];

  const get = (key: string) =>

    sections.find(
      s => s.section_key === key
    );

  const extras = (keys: string[]) =>

    sections

      .filter(
        s =>
          !keys.includes(
            s.section_key
          )
      )

      .map(s => (

        <GenericSection
          key={s.id || s.section_key}
          section={s}
        />

      ));

// ============================================
// NATURATELIER
// ============================================

  if (slug === 'naturatelier') {

    return (

      <>

        <Heading
          section={get('heading')}
        />

        <Photo
          section={get('atelier-room')}
          className="widephoto"
          alt="Naturatelier"
        />

        {get('intro') && (

          <div className="intro">

            <Paragraphs
              content={get('intro')?.content}
            />

            <Action
              section={get('intro')}
            />

          </div>

        )}

        <section className="workshops">

          {sections

            .filter(
              s =>
                /^workshop-[0-4]$/
                  .test(s.section_key)
            )

            .map(s => {

              const href =
                safeUrl(s.button_url);

              const card = (

                <>

                  <Photo
                    section={s}
                    className=""
                  />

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

// ============================================
// WEGBEGLEITUNG
// ============================================

  if (slug === 'wegbegleitung') {

    const textKeys = [

      'vorstellung',
      'lebensgefuehl',
      'begleitung',
      'philosophie'

    ];

    const methode =
      get('methode');

    const begleiter =
      get('wegbegleiter');

    const raum =
      get('begleitungsraum');

    const kennenlernen =
      get('kennenlernen');

    return (

      <>

        <Heading
          section={get('heading')}
        />

        <section className="two">

          {sections

            .filter(
              s =>
                textKeys.includes(
                  s.section_key
                )
            )

            .map(s => (

              <article key={s.section_key}>

                <h2>{s.title}</h2>

                <Paragraphs
                  content={s.content}
                />

                <Action section={s} />

              </article>

            ))}

        </section>

        {methode && (

          <>

            <h2 className="center">

              {methode.title}

            </h2>

            <Photo

              section={methode}

              className="widephoto method"

              alt="Wieder spüren, Entwirrung und Klarheit, Vertrauen und Hingabe, Grenzen wahren, den eigenen Weg gehen, in deine Blüte kommen"

            />

            <Paragraphs
              content={methode.content}
            />

            <Action section={methode} />

          </>

        )}

        <section className="two">

          {begleiter && (

            <article>

              <h2>{begleiter.title}</h2>

              <Photo
                section={begleiter}
                className="feature"
              />

              <Paragraphs
                content={begleiter.content}
              />

              <Action section={begleiter} />

            </article>

          )}

          {raum && (

            <article>

              <Photo
                section={raum}
                className="feature"
              />

              <h2>{raum.title}</h2>

              <Paragraphs
                content={raum.content}
              />

              <Action section={raum} />

            </article>

          )}

        </section>

        {kennenlernen && (

          <div className="center">

            <h2>

              {kennenlernen.title}

            </h2>

            <Action
              section={kennenlernen}
            />

            <Paragraphs
              content={kennenlernen.content}
            />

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

// ============================================
// SEELENSCHWESTERN-KREIS
// ============================================

  if (
    slug === 'seelenschwestern-kreis'
  ) {

    const offenheit =
      get('offenheit');

    const stimme =
      get('stimme');

    const interesse =
      get('interesse');

    return (

      <>

        <Heading
          section={get('heading')}
        />

        <section className="two">

          <Photo

            section={get('circle-room')}

            className="feature"

            alt="Frauenkreis im Naturatelier"

          />

          <article>

            {offenheit && (

              <>

                <h2>{offenheit.title}</h2>

                <Paragraphs
                  content={offenheit.content}
                />

                <Action section={offenheit} />

              </>

            )}

            {stimme && (

              <>

                <h3>{stimme.title}</h3>

                <Photo
                  section={stimme}
                  className="symbol"
                />

                <Paragraphs
                  content={stimme.content}
                />

                <Action section={stimme} />

              </>

            )}

            {interesse && (

              <>

                <Paragraphs
                  content={interesse.content}
                />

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

// ============================================
// ÜBER RUNA NATURA UND KONTAKT
// ============================================

  if (

    slug === 'ueber-runa-natura' ||

    slug === 'kontakt'

  ) {

    return (

      <>

        <Heading
          section={get('heading')}
        />

        {sections

          .filter(
            s =>
              s.section_key !== 'heading'
          )

          .map(s => (

            <GenericSection

              key={s.id || s.section_key}

              section={s}

            />

          ))}

      </>

    );

  }

// ============================================
// NEWSLETTER
// ============================================

  if (slug === 'newsletter') {

    return (

      <>

        <Heading
          section={get('heading')}
        />

        {extras(['heading'])}

        <Newsletter />

      </>

    );

  }

// ============================================
// VERÖFFENTLICHTE CMS WEBSEITEN
// ============================================

  if (published) {

    return (

      <>

        {!sections.some(
          s => s.section_type === 'hero'
        ) && (

          <Heading

            section={{

              section_key: 'page-title',

              title: published.title

            }}

          />

        )}

        {slug === 'datenschutz' && !sections.some(section =>
          (section.button_url?.trim() === '/datenschutzbegehren' && section.button_text?.trim()
            && section.section_type !== 'faq-reference')
          || (section.section_type !== 'hero' && section.section_type !== 'faq' && section.section_type !== 'faq-reference'
            && hasPrivacyRequestLink(section.content))
        ) && <PrivacyRequestEntry />}

        {slug === 'faq' ? <CmsFaqSearch entries={sections.flatMap(section => {
          const key = section.id || section.section_key;
          const content = <GenericSection section={section} />;
          if (section.section_type !== 'faq') return [{ key, content }];
          if (!section.title?.trim() || !section.content?.trim()) return [];
          return [{ key, content, text: `${section.title} ${section.content}` }];
        })} /> : sections.map(section => (
          <GenericSection key={section.id || section.section_key} section={section} privacy={slug === 'datenschutz'} />
        ))}

      </>

    );

  }

// ============================================
// WORKSHOP DETAILSEITEN
// ============================================

  const workshopIndex = websiteWorkshopIndex(slug);
  if (workshopIndex !== null) {

    const [name, img] =

      workshops[workshopIndex];

    return (

      <>

        <Heading

          section={{

            section_key: 'heading',

            title: name,

            subtitle:
              'Natur mit allen Sinnen erleben.'

          }}

        />

        <img

          className="detail"

          src={
            '/images/' + img + '.png'
          }

          alt={name}

        />

        <section className="intro">

          <Link

            className="btn"

            href="/angebote#naturworkshops"

          >

            Angebote und Termine entdecken →

          </Link>

          <div
            style={{
              marginTop: 20
            }}
          >

            <Link

              className="btn"

              href="/kontakt"

            >

              Interesse anmelden →

            </Link>

          </div>

          <div
            style={{
              marginTop: 20
            }}
          >

            <Link

              href="/naturatelier"

              style={{
                color: 'inherit'
              }}

            >

              ← Zurück zum Naturatelier

            </Link>

          </div>

        </section>

      </>

    );

  }

// ============================================
// SEITE NICHT GEFUNDEN
// ============================================

  notFound();

}
