export const growthPath = '/mitglieder/entwicklung';
export const awardAdminPath = '/admin/natur-kompass/auszeichnungen';
export const journalKinds = {
  reflection:'Tagebuch',milestone:'Meilenstein',task:'Abgeschlossene Aufgabe',
  workshop:'Besuchter Workshop',meditation:'Abgeschlossene Meditation'
} as const;
export const growthMetrics = {
  compass:'Kompass-Auswertungen',goal:'Erreichte Ziele',course:'Absolvierte Kurse',meditation:'Abgeschlossene Meditationen',
  workshop:'Erfasste Workshop-Teilnahmen',task:'Abgeschlossene Aufgaben',milestone:'Persönliche Meilensteine',
  active_days:'Tage mit erfasstem Fortschritt',streak:'Aufeinanderfolgende Tage'
} as const;
export const growthPeriods = {week:'Woche',month:'Monat',year:'Jahr'} as const;
export type JournalKind = keyof typeof journalKinds;
export type GrowthMetric = keyof typeof growthMetrics;
export type GrowthPeriod = keyof typeof growthPeriods;
export type JourneyEntry = {id:string;kind:JournalKind;recorded_on:string;title:string;note:string};
export type GrowthAward = {id:string;day:string;title:string;message:string;symbol:string;metric:GrowthMetric;achieved:number};
export type GrowthSnapshot = {
  from:string;to:string;
  totals:Partial<Record<GrowthMetric,number>>;period:Partial<Record<GrowthMetric,number>>;
  series:{day:string;total:number}[];timeline:{day:string;kind:string;title:string}[];
  awards:GrowthAward[];
};

export function growthPeriod(value: unknown): GrowthPeriod {
  return typeof value==='string'&&Object.hasOwn(growthPeriods,value) ? value as GrowthPeriod : 'month';
}

export function growthLabel(kind: string) {
  if (kind==='checkin') return 'Ziel-Fortschritt';
  if (kind==='reflection') return journalKinds.reflection;
  return Object.hasOwn(growthMetrics,kind) ? growthMetrics[kind as GrowthMetric] : 'Eintrag';
}

export function growthShiftDate(day: string,days: number) {
  const date = new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}

export function growthReviewDate(value: unknown,today: string) {
  if (typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>today) return null;
  const date=new Date(value+'T12:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value ? value : null;
}
