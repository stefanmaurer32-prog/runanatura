import Link from 'next/link';
import { formatPrice } from '../../../../lib/public-offers';
import styles from '../../members.module.css';

export default function CourseOffer({ slug, price, packageOnly, packageNames, preview = false }: {
  slug: string;
  price: number;
  packageOnly: boolean;
  packageNames: string[];
  preview?: boolean;
}) {
  const links = [
    ...(packageNames.length ? [{ href: '/mitglieder/mitgliedschaften', label: 'Mitgliedschaftspakete ansehen' }] : []),
    ...(price > 0 ? [{ href: `/mitglieder/bestellungen/anfragen?art=course&angebot=${slug}`, label: 'Lerninhalt einzeln anfragen' }]
      : !packageOnly || !packageNames.length ? [{ href: '/kontakt', label: 'Zugang anfragen' }] : [])
  ];
  return (
    <>
      {price > 0 && <p>Einzelpreis {formatPrice(price / 100)}</p>}
      {packageNames.length > 0 && <p>Enthalten in {packageNames.join(', ')}</p>}
      <div className={styles.materialActions}>
        {links.map(({ href, label }) => preview
          ? <span key={href}>{label}</span>
          : <Link key={href} href={href}>{label}</Link>)}
      </div>
    </>
  );
}
