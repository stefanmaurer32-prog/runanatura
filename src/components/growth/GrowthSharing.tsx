'use client';

import { useEffect,useState } from 'react';
import { cardFormats,growthMetrics,publicCompassPath,type CardFileType,type CardFormat,type GrowthAward } from '../../lib/runa-growth';
import { formatDevelopmentDate } from '../../lib/runa-development-plan';
import styles from '../../app/mitglieder/members.module.css';

type ShareContext = 'growth'|'compass'|'goal';
const presentation = {
  growth:{title:'Mein persönlicher Weg',message:'Ich nehme mir Zeit für das, was mich wachsen lässt.',symbol:'🌿'},
  compass:{title:'Mein Runa Natur Kompass',message:'Ich habe mir einen Moment für meine persönliche Orientierung genommen.',symbol:'🧭'},
  goal:{title:'Ein Schritt auf meinem Weg',message:'Ich nehme mir Zeit für das, was mir wichtig ist.',symbol:'🌱'}
} as const;

function compassLink(slug: string|null|undefined,source: string) {
  const url=new URL(publicCompassPath(slug),window.location.origin);
  url.searchParams.set('utm_source',source);
  url.searchParams.set('utm_medium','teilen');
  return url.href;
}

function openChannel(channel:string,target:string,home:boolean) {
  const link=encodeURIComponent(target);
  const text=encodeURIComponent(home ? 'Entdecke Runa Natura.' : 'Entdecke den Runa Natur Kompass.');
  const shareUrls:Record<string,string>={
    whatsapp:'https://wa.me/?text='+text+'%20'+link,
    telegram:'https://t.me/share/url?url='+link+'&text='+text,
    facebook:'https://www.facebook.com/sharer/sharer.php?u='+link
  };
  if (channel==='mail') window.location.href='mailto:?subject='+text+'&body='+link;
  else window.open(shareUrls[channel],'_blank','noopener,noreferrer');
}

export default function GrowthSharing({award,firstName,progress:ownProgress,highlight,day,context='growth',publicCompassSlug}: {
  award?:GrowthAward;firstName?:string;progress?:string;highlight?:string;day?:string;
  context?:ShareContext;publicCompassSlug?:string|null;
}) {
  const [format,setFormat]=useState<CardFormat>('story');
  const [fileType,setFileType]=useState<CardFileType>('image/png');
  const [includeName,setIncludeName]=useState(false);
  const [includeDate,setIncludeDate]=useState(false);
  const [includeProgress,setIncludeProgress]=useState(false);
  const [includeHighlight,setIncludeHighlight]=useState(false);
  const [card,setCard]=useState<{url:string;file:File}|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [linkField,setLinkField]=useState(false);
  const progress=award ? growthMetrics[award.metric]+' · '+award.achieved : ownProgress;
  const {title,message,symbol}=award??presentation[context];
  const displayDay=award?.day??day;
  const source=award ? 'runa-auszeichnung' : context==='compass' ? 'runa-kompass' : 'runa-entwicklung';
  const link=()=>compassLink(publicCompassSlug,source);
  const home=publicCompassSlug===null;
  const linkLabel=home ? 'Link zu Runa Natura' : 'Link zum Kompass';
  useEffect(()=>()=>{if(card)URL.revokeObjectURL(card.url);},[card]);

  async function prepareCard() {
    setBusy(true);
    setNotice('');
    try {
      const shareUrl=new URL(link());
      const {renderGrowthCard} = await import('./growth-card');
      shareUrl.searchParams.set('utm_content',crypto.randomUUID());
      const blob=await renderGrowthCard({
        format,fileType,shareUrl:shareUrl.href,title,message,symbol,
        details:[includeHighlight && highlight,includeName && firstName,includeDate && displayDay && formatDevelopmentDate(displayDay),
          includeProgress && progress]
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
    const data={files:[card.file],title};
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
    try { await navigator.clipboard.writeText(link()); setNotice('Der Link wurde kopiert.'); setLinkField(false); }
    catch { setNotice('Du kannst den Link im angezeigten Feld auswählen.'); setLinkField(true); }
  }

  return <details className={styles.savedPreview}>
    <summary>{context==='compass' ? 'Kompass-Auswertung teilen' : 'Meine Entwicklung teilen'}</summary>
    <p>Deine Karte entsteht in deinem Browser. Du entscheidest, welche persönlichen Angaben darauf erscheinen.</p>
    <fieldset disabled={busy} className={styles.growthShareOptions}>
      <legend>Karte gestalten</legend>
      <label>Bildformat<select value={format} onChange={event=>{setFormat(event.target.value as CardFormat);setCard(null);}}>
        {Object.entries(cardFormats).map(([id,item])=><option key={id} value={id}>{item.label} · {item.width} × {item.height}</option>)}
      </select></label>
      <label>Dateiformat<select value={fileType} onChange={event=>{setFileType(event.target.value as CardFileType);setCard(null);}}>
        <option value="image/png">PNG</option><option value="image/jpeg">JPG</option>
      </select></label>
      {firstName&&<label><input type="checkbox" checked={includeName} onChange={event=>{setIncludeName(event.target.checked);setCard(null);}}/> Vorname anzeigen</label>}
      {displayDay&&<label><input type="checkbox" checked={includeDate} onChange={event=>{setIncludeDate(event.target.checked);setCard(null);}}/> Datum anzeigen</label>}
      {highlight&&<label><input type="checkbox" checked={includeHighlight}
        onChange={event=>{setIncludeHighlight(event.target.checked);setCard(null);}}/> {context==='goal' ? 'Zielnamen anzeigen' : 'Schwerpunkt anzeigen'}</label>}
      {progress&&<label><input type="checkbox" checked={includeProgress} onChange={event=>{setIncludeProgress(event.target.checked);setCard(null);}}/> {award ? 'Anzahl zum Meilenstein anzeigen' : 'Fortschritt anzeigen'}</label>}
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
    <p>Diese Schaltflächen teilen den Link {home ? 'zu Runa Natura' : 'zum öffentlichen Kompass'}.</p>
    <div className={styles.materialActions}>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('whatsapp',link(),home)}>WhatsApp</button>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('facebook',link(),home)}>Facebook</button>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('telegram',link(),home)}>Telegram</button>
      <button type="button" className={styles.secondary} onClick={()=>openChannel('mail',link(),home)}>E-Mail</button>
      <button type="button" className={styles.secondary} onClick={copyLink}>Link kopieren</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {linkField&&<label>{linkLabel}<input value={link()} readOnly onFocus={event=>event.currentTarget.select()}/></label>}
  </details>;
}
