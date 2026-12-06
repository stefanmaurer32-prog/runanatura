'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  areas, audienceLabels, deviceLabels, devices, menuAreas, menuHasAncestor, menuIcons, menuLimit, menuSiblings,
  mobileModeLabels, readSiteMenu, type MenuArea, type MenuConfiguration, type MenuItem, type SiteMenu
} from '../../../lib/site-navigation';
import { updateSiteMenu } from './actions';
import { assign, flattenedMenu, menuLinkForLabel, moveArea, setPosition, sortUnassigned, type EditArea, type MenuPageLink } from './menu-editing';
import MenuPreview, { type PackageOption } from './MenuPreview';
import type { WebsiteRedirectDestination } from '../../../lib/website-link-review';
import { menuRedirectReplacement, reviewMenuLinks, type MenuLinkIssue } from './menu-link-review';
import styles from './menu.module.css';

const editLabels = { ...menuAreas, unassigned: 'Nicht zugeordnete Menüpunkte' };
const messages = {
  invalid: 'Prüfe Bezeichnungen, Links, Geräte und Untermenüs.',
  conflict: 'Der Entwurf wurde zwischenzeitlich geändert. Lade die Seite neu.',
  error: 'Die Änderung konnte nicht gespeichert werden.'
};

export default function MenuAdmin({ initial, pages, packages, pageDrafts, redirects, checkAvailable }: {
  initial: MenuConfiguration; pages:MenuPageLink[]; packages:PackageOption[];
  pageDrafts: { id: string; slug: string }[]; redirects: WebsiteRedirectDestination[]; checkAvailable: boolean;
}) {
  const [stored,setStored]=useState(initial);
  const [menu,setMenu]=useState<SiteMenu>(initial.draft);
  const [area,setArea]=useState<EditArea>('main');
  const [selected,setSelected]=useState('');
  const [drag,setDrag]=useState<{id:string;area:EditArea}|null>(null);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const dirty=JSON.stringify(menu)!==JSON.stringify(stored.draft);
  const pending=JSON.stringify(stored.draft)!==JSON.stringify(stored.published);
  const item=menu.items.find(row=>row.id===selected);
  const linkByLabel = item?.linkMode
    ? item.linkMode === 'label'
    : Boolean(item && (!item.url || /^\/(?!\/)[^?#]*$/.test(item.url)));
  const labelLink = item && linkByLabel ? menuLinkForLabel(item.label, pages) : null;
  const linkIssues = checkAvailable ? reviewMenuLinks(menu, pages, pageDrafts, redirects) : [];
  const rows=flattenedMenu(menu.items,area);
  const editableAreas=(Object.keys(editLabels) as EditArea[]).filter(key=>key!=='mobile'||menu.mobileMode==='custom');

  useEffect(()=>{
    if (!dirty) return;
    const handler=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',handler);
    return ()=>window.removeEventListener('beforeunload',handler);
  },[dirty]);

  function updateItems(items: MenuItem[]) {
    setMenu(previous=>({...previous,items}));
    setMessage('');
  }

  function patch(changes: Partial<MenuItem>) {
    updateItems(menu.items.map(row=>row.id===selected ? {...row,...changes} : row));
  }

  function jump(target: EditArea) {
    setArea(target);
    setSelected('');
  }

  function editLink(issue: MenuLinkIssue) {
    setArea(issue.area);
    setSelected(issue.id);
    requestAnimationFrame(() => document.getElementById('edit-menu-item')?.focus());
  }

  function applyRedirectTarget(issue: MenuLinkIssue) {
    const url = menuRedirectReplacement(issue);
    if (!url || busy || !menu.items.some(row => row.id === issue.id && row.url === issue.url)) return;
    updateItems(menu.items.map(row => row.id === issue.id ? { ...row, url, linkMode: 'manual' } : row));
    setMessage('Direktes Ziel im Menüentwurf übernommen. Speichere den Entwurf, um die Änderung zu sichern.');
    editLink(issue);
  }

  function create() {
    if (menu.items.length>=menuLimit) return;
    const id=crypto.randomUUID();
    updateItems([...menu.items,{id,label:'',url:'',linkMode:'label',active:true,audience:'all',packageId:null,devices:[...devices],icon:'none',placements:{}}]);
    setArea('unassigned');
    setSelected(id);
  }

  function remove(id:string) {
    if (!window.confirm('Diesen Menüpunkt aus dem Entwurf entfernen?')) return;
    const detached=areas.reduce((items,key)=>assign(items,id,key,false),menu.items);
    updateItems(detached.filter(row=>row.id!==id));
    setSelected('');
  }

  function dropArea(target:EditArea) {
    if (!drag||busy) return;
    updateItems(moveArea(menu.items,drag.id,drag.area,target));
    setArea(target);
    setSelected(drag.id);
    setDrag(null);
  }

  function dropRow(target:MenuItem,after:boolean) {
    if (!drag||busy||drag.id===target.id) return;
    if (area==='unassigned') {
      const siblings=rows.map(row=>row.item).filter(row=>row.id!==drag.id);
      const index=siblings.findIndex(row=>row.id===target.id);
      updateItems(sortUnassigned(menu.items,drag.id,after?siblings[index+1]?.id:target.id));
      setDrag(null);
      return;
    }
    const items=drag.area===area?menu.items:moveArea(menu.items,drag.id,drag.area,area);
    const parentId=target.placements[area]?.parentId??null;
    const siblings=menuSiblings(items,area,parentId).filter(row=>row.id!==drag.id);
    const targetIndex=siblings.findIndex(row=>row.id===target.id);
    updateItems(setPosition(items,area,drag.id,parentId,after?siblings[targetIndex+1]?.id:target.id));
    setDrag(null);
  }

  function changeOrder(row:MenuItem,direction:number) {
    const parentId=area==='unassigned'?null:row.placements[area]?.parentId??null;
    const siblings=area==='unassigned'?rows.map(result=>result.item):menuSiblings(menu.items,area,parentId);
    const index=siblings.findIndex(value=>value.id===row.id);
    if (!siblings[index+direction]) return;
    const before=siblings[direction<0?index-1:index+2]?.id;
    updateItems(area==='unassigned'?sortUnassigned(menu.items,row.id,before):setPosition(menu.items,area,row.id,parentId,before));
  }

  async function persist(operation:'save'|'publish'|'restore') {
    if (busy) return;
    const validated=operation==='save'?readSiteMenu(menu):null;
    if (operation==='save'&&!validated) {setMessage(messages.invalid);return;}
    if (operation==='publish') {
      if (dirty) return;
      const warning = linkIssues.length === 1 ? 'Ein Menülink benötigt eine Prüfung.\n\n'
        : linkIssues.length > 1 ? `${linkIssues.length} Menülinks benötigen eine Prüfung.\n\n` : '';
      if (!window.confirm(`${warning}Den gespeicherten Menüentwurf veröffentlichen?`)) return;
    }
    if (operation==='restore'&&!window.confirm('Die vorherige veröffentlichte Version als Entwurf übernehmen?')) return;

    setBusy(true);
    setMessage('');
    try {
      const result=await updateSiteMenu(operation,stored.revision,stored.version,validated??undefined);
      if (result.status!=='ok') {setMessage(messages[result.status]);return;}
      setStored(result.state);
      setMenu(result.state.draft);
      if (operation==='restore') {
        setArea('main');
        setSelected('');
      }
      setMessage(operation==='save'?'Menüentwurf gespeichert.':operation==='publish'?
        `Version ${result.state.version} wurde veröffentlicht.`:'Vorherige Version als Entwurf geladen.');
    } catch {
      setMessage(messages.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.admin}>
      <section className={styles.panel} aria-label="Veröffentlichung">
        <p>Veröffentlichte Version {stored.version}{dirty?' · Ungespeicherte Änderungen':pending?' · Entwurf zur Veröffentlichung bereit':''}</p>
        <div className={styles.controls}>
          <button type="button" className={styles.secondary} disabled={busy||!dirty} onClick={()=>persist('save')}>Entwurf speichern</button>
          <button type="button" className={styles.primary} disabled={busy||dirty||!pending} onClick={()=>persist('publish')}>Menüs veröffentlichen</button>
          {stored.previous && <button type="button" className={styles.secondary} disabled={busy} onClick={()=>persist('restore')}>Vorherige Version wiederherstellen</button>}
        </div>
        {message&&<p role="status" className={styles.notice}>{message}</p>}
      </section>

      <section className={styles.panel} aria-labelledby="menu-link-review">
        <h2 id="menu-link-review">Linkprüfung</h2>
        {!checkAvailable ? <p role="status">Der Abgleich mit den veröffentlichten Seiten ist gerade nicht verfügbar.</p>
          : linkIssues.length ? <ul className={styles.linkIssues}>
            {linkIssues.map(issue => <li key={issue.id}>
              <p><strong>{issue.label || 'Neuer Menüpunkt'}</strong> · <span>{issue.url}</span></p>
              <p>{issue.redirectTo ? <>Weiterleitung auf {issue.redirectTo}. Verlinke das Ziel direkt.</>
                : issue.pageId ? 'Die Zielseite ist noch nicht veröffentlicht.' : 'Für diese Adresse ist keine veröffentlichte Seite hinterlegt.'}</p>
              <div className={styles.controls}>
                <button type="button" className={styles.secondary} disabled={busy} onClick={() => editLink(issue)}>
                  Link bearbeiten<span className={styles.screenReader}> · {issue.label || 'Neuer Menüpunkt'}</span>
                </button>
                {menuRedirectReplacement(issue) && <button type="button" className={styles.secondary} disabled={busy}
                  onClick={() => applyRedirectTarget(issue)}>
                  Direktes Ziel übernehmen<span className={styles.screenReader}> · {issue.label || 'Neuer Menüpunkt'}</span>
                </button>}
                {issue.pageId && <Link href={`/admin/webseiten/${issue.pageId}`} target="_blank" rel="noopener">
                  Zielseite öffnen
                </Link>}
              </div>
            </li>)}
          </ul> : <p>Für die geprüften internen Adressen gibt es ein bekanntes Seitenziel.</p>}
      </section>

      <section className={styles.panel} aria-labelledby="menu-structure">
        <h2 id="menu-structure">Menübereiche</h2>
        <label>Smartphone-Menü
          <select value={menu.mobileMode} disabled={busy} onChange={event=>{
            const mobileMode=event.target.value as SiteMenu['mobileMode'];
            setMenu(old=>({...old,mobileMode}));
            if(area==='mobile'&&mobileMode!=='custom') jump('main');
          }}>
            {Object.entries(mobileModeLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className={styles.tabs} aria-label="Menübereiche">
          {editableAreas.map(key=><button type="button" key={key} className={styles.secondary}
            aria-pressed={area===key} disabled={busy} onClick={()=>jump(key)}
            onDragOver={event=>{if(drag)event.preventDefault();}}
            onDrop={event=>{event.preventDefault();dropArea(key);}}>{editLabels[key]}</button>)}
        </div>
        <div className={styles.controls}>
          <h3>{editLabels[area]}</h3>
          <button type="button" className={styles.secondary} disabled={busy||menu.items.length>=menuLimit} onClick={create}>Menüpunkt erstellen</button>
        </div>
        {rows.length ? (
          <ul className={styles.items}>
            {rows.map(({item:row,depth})=>{
              const siblings=area==='unassigned'?rows.map(candidate=>candidate.item):menuSiblings(menu.items,area,row.placements[area]?.parentId??null);
              const index=siblings.findIndex(value=>value.id===row.id);
              return <li key={row.id} className={styles.row} style={{marginInlineStart:`${Math.min(depth,4)*0.7}rem`}}
                draggable={!busy} onDragStart={event=>{
                  event.dataTransfer.setData('text/plain',row.id);
                  event.dataTransfer.effectAllowed='move';
                  setDrag({id:row.id,area});
                }} onDragEnd={()=>setDrag(null)}
                onDragOver={event=>{if(drag)event.preventDefault();}}
                onDrop={event=>{
                  event.preventDefault();
                  const bounds=event.currentTarget.getBoundingClientRect();
                  dropRow(row,event.clientY>bounds.top+bounds.height/2);
                }}>
                <button type="button" className={styles.itemButton} disabled={busy} aria-pressed={selected===row.id}
                  onClick={()=>setSelected(row.id)}>
                  {row.icon!=='none'&&<span aria-hidden="true">{menuIcons[row.icon][0]} </span>}
                  {row.label||'Neuer Menüpunkt'}{!row.active&&<small> · Deaktiviert</small>}
                </button>
                <div className={styles.order}>
                  <button type="button" className={styles.secondary} disabled={busy||index<1}
                    aria-label={`${row.label} nach oben verschieben`} onClick={()=>changeOrder(row,-1)}>↑</button>
                  <button type="button" className={styles.secondary} disabled={busy||index>=siblings.length-1}
                    aria-label={`${row.label} nach unten verschieben`} onClick={()=>changeOrder(row,1)}>↓</button>
                </div>
              </li>;
            })}
          </ul>
        ) : <p>In diesem Bereich sind keine Menüpunkte zugeordnet.</p>}
      </section>

      {item&&<section className={styles.panel} aria-labelledby="edit-menu-item">
        <h2 id="edit-menu-item" tabIndex={-1}>Menüpunkt bearbeiten</h2>
        <fieldset className={styles.fields} disabled={busy}>
          <label>Bezeichnung<input value={item.label} maxLength={100} onChange={event=>{
            const label = event.target.value;
            patch(linkByLabel ? {label,url:menuLinkForLabel(label,pages).url,linkMode:'label'} : {label});
          }}/></label>
          <label><input type="checkbox" checked={linkByLabel} onChange={event=>{
            if (!event.target.checked) { patch({linkMode:'manual'}); return; }
            patch({linkMode:'label',url:menuLinkForLabel(item.label,pages).url});
          }}/> Verlinkung aus Bezeichnung übernehmen</label>
          <label>Verlinkung<input value={item.url} maxLength={1400} list="menu-live-pages"
            onChange={event=>patch({url:event.target.value,linkMode:'manual'})}/></label>
          {labelLink && item.label.trim() && item.url === labelLink.url && <small>
            {labelLink.published ? 'Adresse der veröffentlichten Seite'
              : labelLink.url ? 'Adresse aus der Bezeichnung erzeugt'
                : 'Gib eine Bezeichnung mit Buchstaben oder Ziffern ein oder trage die Verlinkung direkt ein.'}
          </small>}
          <datalist id="menu-live-pages">{pages.map((page,index)=><option key={index} value={page.url}>{page.label}</option>)}</datalist>
          <label>Symbol<select value={item.icon} onChange={event=>patch({icon:event.target.value as MenuItem['icon']})}>
            {Object.entries(menuIcons).map(([key,[symbol,label]])=><option key={key} value={key}>{symbol} {label}</option>)}
          </select></label>
          <label>Sichtbarkeit<select value={item.audience} onChange={event=>{
            const audience=event.target.value as MenuItem['audience'];
            patch({audience,packageId:audience==='package'?item.packageId:null});
          }}>{Object.entries(audienceLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          {item.audience==='package'&&<label>Mitgliedschaftspaket<select value={item.packageId??''}
            onChange={event=>patch({packageId:event.target.value||null})}>
            <option value="">Bitte auswählen</option>
            {packages.map(pkg=><option key={pkg.id} value={pkg.id}>{pkg.name}</option>)}
          </select></label>}
          <fieldset className={styles.options}>
            <legend>Anzeigeoptionen</legend>
            <label><input type="checkbox" checked={item.active} onChange={event=>patch({active:event.target.checked})}/> Menüpunkt aktiv</label>
            {areas.filter(key=>key!=='mobile'||menu.mobileMode==='custom'||item.placements.mobile).map(key=>(
              <div className={styles.placement} key={key}>
                <label><input type="checkbox" checked={Boolean(item.placements[key])}
                  onChange={event=>updateItems(assign(menu.items,item.id,key,event.target.checked))}/> {menuAreas[key]}</label>
                {item.placements[key]&&<label>Untermenü in {menuAreas[key]}
                  <select value={item.placements[key]?.parentId??''}
                    onChange={event=>updateItems(setPosition(menu.items,key,item.id,event.target.value||null))}>
                    <option value="">Oberste Ebene</option>
                    {flattenedMenu(menu.items,key).filter(({item:parent})=>parent.id!==item.id&&!menuHasAncestor(menu.items,key,parent,item.id))
                      .map(({item:parent,depth})=><option value={parent.id} key={parent.id}>{'  '.repeat(depth)}{parent.label||'Neuer Menüpunkt'}</option>)}
                  </select>
                </label>}
              </div>
            ))}
          </fieldset>
          <fieldset className={styles.options}>
            <legend>Geräte</legend>
            {devices.map(key=><label key={key}><input type="checkbox" checked={item.devices.includes(key)}
              onChange={event=>patch({devices:event.target.checked?[...item.devices,key]:item.devices.filter(device=>device!==key)})}/> {deviceLabels[key]}</label>)}
          </fieldset>
          <label>Verschieben nach<select value="" onChange={event=>{
            if(event.target.value) {
              const target=event.target.value as EditArea;
              updateItems(moveArea(menu.items,item.id,area,target));
              setArea(target);
            }
          }}>
            <option value="">Menübereich wählen</option>
            {editableAreas.filter(key=>key!==area).map(key=><option key={key} value={key}>{editLabels[key]}</option>)}
          </select></label>
          <button type="button" className={styles.secondary} onClick={()=>remove(item.id)}>Menüpunkt aus Entwurf entfernen</button>
        </fieldset>
      </section>}
      <MenuPreview menu={{...menu,items:menu.items.filter(row=>row.label.trim() && readSiteMenu({ ...menu,items:[{...row,placements:{}}] }))}}
        packages={packages}/>
    </div>
  );
}
