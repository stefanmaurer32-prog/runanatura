import Link from 'next/link';
import { formatPrice } from '../../../../lib/public-offers';
import styles from '../../members.module.css';

export default function CourseOffer({ price, packageOnly, packageNames }: {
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
        <Link href="/kontakt">{packageOnly && packageNames.length ? 'Paket anfragen' : 'Zugang anfragen'}</Link>
      </div>
    </>
  );
}
