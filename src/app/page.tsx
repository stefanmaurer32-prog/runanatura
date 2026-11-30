import Link from 'next/link';
import Newsletter from './newsletter';

const offers = [
  {
    title: 'Naturatelier',
    img: 'atelier',
    slug: 'naturatelier'
  },
  {
    title: 'Wegbegleitung',
    img: 'weg',
    slug: 'wegbegleitung'
  },
  {
    title: 'Seelenschwestern-Kreis',
    img: 'kreis',
    slug: 'seelenschwestern-kreis'
  }
];

export default function Home() {
  return (
    <>
      <section className="offers">

        {offers.map((offer) => (
          <article key={offer.slug}>

            <Link href={`/${offer.slug}`}>
              <img
                className="round"
                src={`/images/${offer.img}.png`}
                alt={offer.title}
              />
            </Link>

            <h2>{offer.title}</h2>

            <small className="coming">
              {offer.slug === 'seelenschwestern-kreis'
                ? 'Demnächst verfügbar'
                : '\u00A0'}
            </small>

            <Link
              className="btn"
              href={`/${offer.slug}`}
            >
              Mehr erfahren →
            </Link>

          </article>
        ))}

      </section>

      <Newsletter />

    </>
  );
}
