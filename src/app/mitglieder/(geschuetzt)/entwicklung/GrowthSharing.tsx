'use client';

import { useEffect,useState } from 'react';
import type { GrowthAward } from '../../../../lib/runa-growth';
import { growthMetrics } from '../../../../lib/runa-growth';
import { formatDevelopmentDate } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';
import { cardFormats,renderGrowthCard,type CardFileType,type CardFormat } from './growth-card';

function compassLink() {
  const url=new URL('/natur-kompass',window.location.origin);
  url.searchParams.set('utm_source','runa-auszeichnung');
  url.searchParams.set('utm_medium','teilen');
  return url.href;
}

function openChannel(channel:string) {
  const link=encodeURIComponent(compassLink());
  const text=encodeURIComponent('Entdecke den Runa Natur Kompass.');
  const shareUrls:Record<string,string>={
    whatsapp:'https://wa.me/?text='+text+'%20'+link,
    telegram:'https://t.me/share/url?url='+link+'&text='+text,
    facebook:'https://www.facebook.com/sharer/sharer.php?u='+link
  };
  if (channel==='mail') window.location.href='mailto:?subject='+text+'&body='+link;
  else window.open(shareUrls[channel],'_blank','noopener,noreferrer');
}

export default function GrowthSharing({award,firstName,details}: {
  award?:GrowthAward;firstName?:string;details?:string;
}) {
  const [format,setFormat]=useState<CardFormat>('story');
  const [fileType,setFileType]=useState<CardFileType>('image/png');
  const [includeName,setIncludeName]=useState(false);
  const [includeDate,setIncludeDate]=useState(false);
  const [includeProgress,setIncludeProgress]=useState(false);
  const [card,setCard]=useState<{url:string;file:File}|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const progress=award ? growthMetrics[award.metric]+' · '+award.achieved : details;
  useEffect(()=>()=>{if(card)URL.revokeObjectURL(card.url);},[card]);

  async function prepareCard() {
    setBusy(true);
    setNotice('');
    try {
      const shareUrl=new URL(compassLink());
      shareUrl.searchParams.set('utm_content',crypto.randomUUID());
      const blob=await renderGrowthCard({
        format,fileType,shareUrl:shareUrl.href,title:award?.title??'Mein persönlicher Weg',
        message:award?.message??'Ich nehme mir Zeit für das, was mich wachsen lässt.',symbol:award?.symbol??'🌿',
        details:[includeName && firstName,includeDate && award && formatDevelopmentDate(award.day),includeProgress && progress]
          .filter((field):field is string=>typeof field==='string'&&!!field)
      });
      const file=new File([blob],'runa-natura-'+format+(fileType==='image/png'?'.png':'.jpg'),{type:fileType});
      setCard({file,url:URL.createObjectURL(file)});
    } catch {
      setNotice('Die Karte konnte gerade nicht erstellt werden.');
    } finally { setBusy(false); }
  }

  async function shareCard() {
    if (!card) return;
    const data={files:[card.file],title:award?.title??'Mein persönlicher Weg'};
    if (!navigator.canShare?.(data)) {
      setNotice('Auf diesem Gerät kannst du das Bild herunterladen und danach in deiner App auswählen.');
      return;
    }
    try { await navigator.share(data); }
    catch (error) {
      if (!(error instanceof DOMException&&error.name==='AbortError')) setNotice('Das Teilen konnte nicht gestartet werden.');
    }
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(compassLink()); setNotice('Der Link wurde kopiert.'); }
    catch { setNotice('Du findest den Link im Feld «Link zum Kompass».'); }
  }

  return <details className={styles.savedPreview}>
    <summary>Meine Entwicklung teilen</summary>
    <p>Die Karte entsteht in deinem Browser. Vorname, Datum und Fortschritt erscheinen nur nach deiner Auswahl.</p>
    <fieldset disabled={busy} className={styles.growthShareOptions}>
      <legend>Karte gestalten</legend>
      <label>Bildformat<select value={format} onChange={event=>{setFormat(event.target.value as CardFormat);setCard(null);}}>
        {Object.entries(cardFormats).map(([id,item])=><option key={id} value={id}>{item.label} · {item.width} × {item.height}</option>)}
      </select></label>
      <label>Dateiformat<select value={fileType} onChange={event=>{setFileType(event.target.value as CardFileType);setCard(null);}}>
        <option value="image/png">PNG</option><option value="image/jpeg">JPG</option>
      </select></label>
      {firstName&&<label><input type="checkbox" checked={includeName} onChange={event=>{setIncludeName(event.target.checked);setCard(null);}}/> Vorname anzeigen</label>}
      {award&&<label><input type="checkbox" checked={includeDate} onChange={event=>{setIncludeDate(event.target.checked);setCard(null);}}/> Datum anzeigen</label>}
      {progress&&<label><input type="checkbox" checked={includeProgress} onChange={event=>{setIncludeProgress(event.target.checked);setCard(null);}}/> Anzahl zum Meilenstein anzeigen</label>}
      <button type="button" className={styles.secondary} onClick={prepareCard}>Karte erstellen</button>
    </fieldset>
    {busy&&<p role="status">Die Karte wird erstellt …</p>}
    {card&&<>
      <img className={styles.growthCardPreview} src={card.url} alt="Vorschau der persönlichen Runa-Natura-Karte"/>
      <div className={styles.materialActions}>
        <a href={card.url} download={card.file.name}>Bild herunterladen</a>
        <button type="button" className={styles.secondary} onClick={shareCard}>Bild über das Gerät teilen</button>
      </div>
      <p>Für Instagram, Stories oder WhatsApp Status kannst du das Bild in der jeweiligen App auswählen.</p>
    </>}
    <div className={styles.materialActions}>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('whatsapp')}>WhatsApp</button>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('facebook')}>Facebook</button>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('telegram')}>Telegram</button>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('mail')}>E-Mail</button>
      <button type="button" className={styles.secondary} onClick={copyLink}>Link kopieren</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {notice.includes('Link zum Kompass')&&<label>Link zum Kompass<input value={compassLink()} readOnly onFocus={event=>event.currentTarget.select()}/></label>}
  </details>;
}
