export const hubPath = '/admin/ki-unternehmenszentrale';
export const workspace = 'runa-natura';
export const providerKinds = { local: 'Lokaler KI-Dienst', openrouter: 'OpenRouter', compatible: 'OpenAI-kompatibler Anbieter' } as const;
export const classifications = { public: 'Öffentlich', internal: 'Intern', confidential: 'Vertraulich' } as const;
export const routingModes = {
  manual: 'Manuell', cheap: 'Geringste API-Kosten', fast: 'Schnellstes Modell', quality: 'Höchste Bewertung',
  balanced: 'Ausgewogen', private: 'Lokale Modelle bevorzugen', local: 'Ausschliesslich lokal'
} as const;
export const intervals = { manual: 'Manuell', daily: 'Täglich', weekly: 'Wöchentlich', monthly: 'Monatlich', quarterly: 'Quartalsweise' } as const;
export const agentModes = { recommendations: 'Empfehlungen erstellen', approval: 'Aufgaben zur Freigabe vorbereiten' } as const;

export type ProviderKind = keyof typeof providerKinds;
export type Classification = keyof typeof classifications;
export type RoutingMode = keyof typeof routingModes;
export type Model = { id: string; name: string; input: number | null; output: number | null; request: number | null; context: number | null; manual?: boolean; quality?: number };
export type Provider = {
  id: string; kind: ProviderKind; name: string; endpoint: string; enabled: boolean; privacy: Classification;
  budget: number; monthlyCalls?: number | null; secret: string | null; models: Model[]; quota: { freeTier: boolean; remaining: number | null } | null;
};
export type AgentSettings = {
  name: string; mission: string; sources: string; model: string; enabled: boolean;
  budget: number; monthlyCalls?: number | null; mode: keyof typeof agentModes; cadence: keyof typeof intervals;
};
export type HubConfig = {
  agents: Record<string, AgentSettings>; providers: Provider[];
  changes: { label: string; at: string }[];
};
export type Run = { provider_id: string; provider: string; model: string; ms: number; cost_usd: number | null; success: boolean; created_at: string };
export type Candidate = { key: string; provider: Provider; model: Model };
export type ModelReply = { key: string; provider: string; model: string; text?: string; ms?: number; cost?: number | null; error?: string };

export const agentProfiles = [
  ['leitung', 'Geschäftsleitung', 'Ziele priorisieren und Empfehlungen zusammenführen'],
  ['analyse', 'Business-Analyst', 'Kennzahlen und Veränderungen prüfen'],
  ['finanzen', 'Finanzmanager', 'Umsatz, Kosten und Liquidität analysieren'],
  ['marketing', 'Marketingmanager', 'Kampagnen und Reichweite untersuchen'],
  ['vertrieb', 'Vertriebsmanager', 'Verkaufschancen und Kundenbindung beurteilen'],
  ['kundenservice', 'Kundenservice', 'Anfragen und wiederkehrende Anliegen auswerten'],
  ['content', 'Content-Manager', 'Redaktionelle Entwürfe vorbereiten'],
  ['strategie', 'Strategieberater', 'Geschäftsmodelle und Wachstumsoptionen bewerten'],
  ['wettbewerb', 'Wettbewerbsanalyst', 'Markt und Wettbewerbsumfeld beobachten'],
  ['organisation', 'Organisationsmanager', 'Termine, Aufgaben und Ressourcen planen'],
  ['qualitaet', 'Qualitätsmanager', 'Fehler und Qualitätsrisiken erkennen'],
  ['innovation', 'Innovationsmanager', 'Neue Angebote und Produkte untersuchen'],
  ['automatisierung', 'Automatisierungsmanager', 'Wiederkehrende Abläufe analysieren'],
  ['seo', 'SEO-Manager', 'Sichtbarkeit und Webseitenstruktur beurteilen'],
  ['produkt', 'Produktmanager', 'Angebote und Preisoptionen vergleichen']
] as const;

export const emptyModel = (id: string): Model => ({ id, name: id, input: null, output: null, request: null, context: null, manual: true });
export const modelId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9:_.@\/-]{1,180}$/i.test(value);
export const providerId = (value: string) => /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const modelKey = (provider: string, model: string) => provider + '/' + model;

export function selection(value: string) {
  const separator = value.indexOf('/');
  const provider = value.slice(0, separator), model = value.slice(separator + 1);
  return providerId(provider) && modelId(model) ? { provider, model } : null;
}

export function agentsFor(config: HubConfig) {
  return agentProfiles.map(([id, name, mission]) => ({
    id, settings: config.agents[id] ?? { name, mission, sources: '', model: '', enabled: false, budget: 0, mode: 'recommendations', cadence: 'manual' } satisfies AgentSettings
  }));
}

export function catalogue(config: HubConfig): Candidate[] {
  return config.providers.flatMap(provider => provider.models.map(model => ({ key: modelKey(provider.id, model.id), provider, model })));
}

export function input(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export function budget(value: string) {
  return /^(?:0|[1-9]\d{0,5})(?:[.,]\d{1,2})?$/.test(value) ? Math.round(Number(value.replace(',', '.')) * 100) : null;
}

export const highestMonthlyCallLimit = 1_000_000;

export function monthlyCallLimit(value: string) {
  if (!value) return null;
  if (!/^(0|[1-9]\d{0,6})$/.test(value) || Number(value)>highestMonthlyCallLimit) return undefined;
  return Number(value);
}

export function permitted(provider: Provider, model: Model, classification: Classification) {
  const levels = Object.keys(classifications);
  const level = levels.indexOf(classification);
  if (!provider.enabled || level < 0 || level > levels.indexOf(provider.privacy)) return false;
  if (provider.kind === 'local') return true;
  return provider.kind === 'openrouter' && classification !== 'confidential' && Boolean(provider.secret) && model.id.endsWith(':free') &&
    model.input === 0 && model.output === 0 && model.request === 0;
}

export function rankModels(candidates: Candidate[], runs: Run[], mode: RoutingMode, classification: Classification, manual: string, prompt: string) {
  const eligible = candidates.filter(({ provider, model, key }) => permitted(provider, model, classification) &&
    (!model.context || new TextEncoder().encode(prompt).length + 544 <= model.context) &&
    (mode !== 'local' || provider.kind === 'local') && (mode !== 'manual' || manual === key));
  const metric = ({ provider, model }: Candidate) => ({
    latency: runs.find(run => run.provider_id === provider.id && run.model === model.id && run.success)?.ms ?? 30000,
    quality: model.quality ?? 0, remote: Number(provider.kind !== 'local')
  });
  return eligible.sort((a, b) => {
    const x = metric(a), y = metric(b);
    const speed = x.latency - y.latency, grade = y.quality - x.quality;
    if (mode === 'private') return x.remote - y.remote || speed;
    if (mode === 'quality') return grade || speed;
    if (mode === 'balanced') return (x.latency / (1 + x.quality)) - (y.latency / (1 + y.quality));
    // Every eligible pilot model has zero external API fees, so price ties use measured latency.
    return speed || grade;
  });
}
