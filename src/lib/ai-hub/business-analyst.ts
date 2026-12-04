import 'server-only';

import { formatSwissInteger as count } from '../format-swiss-integer';
import { businessOverviewPath, type BusinessActivity, type BusinessOverview } from './business-overview';
import { catalogue, hubPath, permitted, type Candidate, type HubConfig } from './config';

export const businessAnalystAgentId = 'analyse';
export const businessAnalystPath = hubPath + '/business-analyst';

const monthFormat = new Intl.DateTimeFormat('de-CH',{month:'long',year:'numeric',timeZone:'UTC'});
export const analystMonthName = (month: string) => monthFormat.format(new Date(month+'T00:00:00Z'));

export function analystModel(config: HubConfig) {
  const agent = config.agents[businessAnalystAgentId];
  if (!agent?.enabled || !agent.model) return null;
  const entry = catalogue(config).find(candidate=>candidate.key===agent.model);
  return entry && permitted(entry.provider,entry.model,'internal') ? entry : null;
}

export function analystCanIncludeActivity({provider,model}: Candidate) {
  return provider.kind==='local' && permitted(provider,model,'confidential');
}

type Finding = { id: string; title: string; evidence: string; href: string; link: string };

export function businessFindings(overview: BusinessOverview): Finding[] {
  const findings: Finding[] = [];
  const [previous, latest] = overview.months.slice(-3,-1);
  if (overview.open_orders > 0) findings.push({
    id:'orders',title:'Offene digitale Bestellanfragen',
    evidence:`${count(overview.open_orders)} digitale Bestellanfragen warten auf Bearbeitung.`,
    href:'/admin/bestellungen',link:'Bestellanfragen ansehen'
  });
  if (overview.upcoming_sessions > 0 && overview.upcoming_bookings === 0) findings.push({
    id:'bookings',title:'Kommende Termine prüfen',
    evidence:`In den nächsten 30 Tagen sind ${count(overview.upcoming_sessions)} Termine geplant. Für diese Termine ist aktuell keine bestätigte Buchung erfasst.`,
    href:'/admin/buchungen',link:'Zum Kalender'
  });
  if (previous && latest && latest.order_requests < previous.order_requests) findings.push({
    id:'requests',title:'Weniger digitale Bestellanfragen',
    evidence:`${analystMonthName(latest.month)} · ${count(latest.order_requests)} Anfragen. ${analystMonthName(previous.month)} · ${count(previous.order_requests)} Anfragen.`,
    href:businessOverviewPath,link:'Monatsverlauf öffnen'
  });
  if (previous && latest && latest.received_bookings < previous.received_bookings) findings.push({
    id:'received',title:'Weniger erfasste Buchungen',
    evidence:`${analystMonthName(latest.month)} · ${count(latest.received_bookings)} Buchungen. ${analystMonthName(previous.month)} · ${count(previous.received_bookings)} Buchungen.`,
    href:businessOverviewPath,link:'Monatsverlauf ansehen'
  });
  if (overview.failed_model_calls > 0) findings.push({
    id:'models',title:'Fehlgeschlagene Modellaufrufe',
    evidence:`Im laufenden Monat wurden ${count(overview.failed_model_calls)} fehlgeschlagene Aufrufe protokolliert.`,
    href:hubPath+'#verlauf',link:'Aktivitätsprotokoll ansehen'
  });
  return findings;
}

export function businessAnalysisPrompt(overview: BusinessOverview,activity?: BusinessActivity) {
  const metrics = {
    datenstand:overview.snapshot_at, zeitzone:'Europe/Zurich',
    monatswerte:overview.months.map((month,index)=>({
      monat:month.month, laufender_monat:index===overview.months.length-1,
      digitale_bestellanfragen:month.order_requests,
      bezahlte_digitale_bestellungen:month.confirmed_orders,
      bestaetigte_digitale_betraege_rappen:month.confirmed_rappen,
      erfasste_buchungen_ohne_tests:month.received_bookings
    })),
    offene_digitale_bestellanfragen:overview.open_orders,
    geplante_termine_naechste_30_tage:overview.upcoming_sessions,
    bestaetigte_buchungen_fuer_diese_termine:overview.upcoming_bookings,
    bestaetigte_mitgliederkonten:overview.member_accounts,
    mitglieder_mit_aktivem_paket:overview.package_members,
    ...(activity ? {lernwelt_audiothek_community:{
      datenstand:activity.snapshot_at,
      veroeffentlichte_kurse:activity.published_courses,
      veroeffentlichte_arbeitsbuecher:activity.published_workbooks,
      veroeffentlichte_lernmaterialien:activity.published_learning_materials,
      mitglieder_mit_fortschritt_in_aktueller_fassung:activity.members_with_progress,
      veroeffentlichte_meditationen:activity.published_audio,
      geplante_meditationsveroeffentlichungen:activity.scheduled_audio,
      workshop_monatswerte:activity.months.map((month,index)=>({
        monat:month.month,laufender_monat:index===activity.months.length-1,
        buchungen_mit_bestaetigter_teilnahme:month.confirmed_workshop_bookings
      })),
      community_monatswerte:activity.months.map((month,index)=>({
        monat:month.month,laufender_monat:index===activity.months.length-1,
        aktuell_sichtbare_beitraege:month.community_posts,aktuell_sichtbare_antworten:month.community_replies
      }))
    }} : {})
  };
  return [
    'Erstelle einen kurzen internen Kennzahlenbericht für Runa Natura in Schweizer Hochdeutsch.',
    'Verwende ausschliesslich die untenstehenden aggregierten Daten. Nenne bis zu zwei beobachtete Veränderungen und bis zu drei Prüfschritte. Begründe jeden Prüfschritt mit einer Kennzahl.',
    'Vergleiche nur abgeschlossene Monate miteinander. Kennzeichne den laufenden Monat als Zwischenstand. Trenne Beobachtung und mögliche Erklärung. Erfinde keine Ursachen oder Prognosen.',
    'Die Beträge in Rappen umfassen ausschliesslich als bezahlt bestätigte digitale Bestellungen. Bezeichne sie entsprechend. Gib bei fehlender Datengrundlage an, was sich noch nicht beurteilen lässt.',
    ...(activity ? ['Kennzeichne den Lernfortschritt und die veröffentlichten Inhalte als aktuellen Bestand. Die Community-Zahlen zählen aktuell sichtbare Beiträge und Antworten in ihrem Erstellungsmonat. Die Workshop-Zahlen zählen Buchungen mit bestätigter Teilnahme im Abschlussmonat des Workshops.'] : []),
    JSON.stringify(metrics)
  ].join('\n');
}
