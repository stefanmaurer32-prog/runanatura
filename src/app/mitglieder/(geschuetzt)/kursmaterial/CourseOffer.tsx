import Link from 'next/link';
import { formatPrice } from '../../../../lib/public-offers';
import styles from '../../members.module.css';

export default function CourseOffer({ slug, price, packageOnly, packageNames }: {
  slug: string;
  price: number;
  packageOnly: boolean;
  packageNames: string[];
}) {
  return (
    <>
      {price > 0 && <p>Einzelpreis {formatPrice(price / 100)}</p>}
      {packageNames.length > 0 && <p>Enthalten in {packageNames.join(', ')}</p>}
      <div className={styles.materialActions}>
        {packageNames.length > 0 && <Link href="/mitglieder/mitgliedschaften">Mitgliedschaftspakete ansehen</Link>}
        {price > 0 ? <Link href={`/mitglieder/bestellungen/anfragen?art=course&angebot=${slug}`}>Lerninhalt einzeln anfragen</Link>
          : (!packageOnly || packageNames.length === 0) && <Link href="/kontakt">Zugang anfragen</Link>}
      </div>
    </>
  );
}
