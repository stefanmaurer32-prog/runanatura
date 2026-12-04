import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { compassCanPublish, compassSlugValid, readCompass } from '../../../../../lib/compass-definition';
import { requireAudioAdmin } from '../../../../../lib/runa-audio';
import { compassDestinations, compassDraftTable } from '../../../../../lib/runa-compass';
import Compass from '../../../../../components/compass/Compass';
import styles from '../../../../mitglieder/members.module.css';

export const dynamic='force-dynamic';
export const metadata: Metadata={title:'Kompass-Vorschau | RUNA NATURA',robots:{index:false,follow:false}};

export default async function CompassPreview({params}:{params:Promise<{slug:string}>}) {
  const {supabase}=await requireAudioAdmin();
  const {slug}=await params;
  if(!compassSlugValid(slug))notFound();
  const {data,error}=await supabase.from(compassDraftTable).select('definition').eq('slug',slug).maybeSingle();
  const def=readCompass(data?.definition);
  if(error)throw error;
  if(!def)notFound();
  const links=await compassDestinations(def);
  return <section className={styles.members}>
    <Link href={`/admin/natur-kompass/${slug}`}>Zum Entwurf</Link>
    <p className={styles.notice}>Vorschau des gespeicherten Entwurfs</p>
    {!compassCanPublish(def) && <p>Ergänze die offenen Angaben vor der Veröffentlichung.</p>}
    <Compass definition={def} destinations={links}/>
  </section>;
}
