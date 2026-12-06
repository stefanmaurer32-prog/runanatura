import { hubPath } from '../../lib/ai-hub/config';

type AdminSection = { title: string; href: string; description: string };
type AdminSectionGroup = AdminSection & { icon: string; sections: AdminSection[] };

export const websiteAdmin: AdminSectionGroup = {
  title: 'Webseitenverwaltung',
  href: '/admin/webseitenverwaltung',
  icon: '🌐',
  description: 'Seiten, Medien, Design, Menüs, SEO und Rechtliches verwalten',
  sections: [
    { title: 'Seiten & Inhalte', href: '/admin/webseiten', description: 'Seiten anlegen, Inhalte bearbeiten und freigeben' },
    { title: 'FAQ', href: '/admin/webseitenverwaltung/faq', description: 'Häufige Fragen, Antworten und ihre Verwendung verwalten' },
    { title: 'Medienbibliothek', href: '/admin/medien', description: 'Bilder und Dateien für die Website verwalten' },
    { title: 'Designverwaltung', href: '/admin/design', description: 'Logo, Hintergrund, Farben und Schriften bearbeiten' },
    { title: 'Menüverwaltung', href: '/admin/menue', description: 'Menüpunkte bearbeiten und sortieren' },
    { title: 'SEO', href: '/admin/seo', description: 'Titel und Beschreibungen für Suchmaschinen prüfen und bearbeiten' },
    { title: 'Rechtliche Dokumente', href: '/admin/rechtliches', description: 'AGB, Datenschutz und Versionshistorie verwalten' }
  ]
};

export const offerAdmin: AdminSectionGroup = {
  title: 'Angebote & Buchungen',
  href: '/admin/angebote-buchungen',
  icon: '🌿',
  description: 'Angebote und Termine pflegen sowie Buchungen einsehen',
  sections: [
    { title: 'Coaching & Workshops', href: '/admin/angebote', description: 'Angebote, Preise und Buchungseinstellungen verwalten' },
    { title: 'Kalender & Buchungen', href: '/admin/buchungen', description: 'Termine, Teilnehmende und Wartelisten nach Woche ansehen' },
    { title: 'Kursdurchführung prüfen', href: '/admin/buchungen/durchfuehrung', description: 'Mindestteilnahme, Vorwarnungen und interne Durchführungsentscheide prüfen' },
    { title: 'Terminverwaltung', href: '/admin/termine', description: 'Einzeltermine planen und bearbeiten' },
    { title: 'Terminserien', href: '/admin/termine/serien', description: 'Wiederkehrende Termine planen und bearbeiten' }
  ]
};

export type AdminModule = {
  icon: string;
  title: string;
  description: string;
  href?: string;
  actionLabel?: string;
};

export const adminModules: AdminModule[] = [
  websiteAdmin,
  offerAdmin,
  {
    icon: '🔒',
    title: 'Kontosicherheit',
    description: 'Zwei-Faktor-Anmeldung einrichten und prüfen',
    href: '/admin/kontosicherheit'
  },
  {
    icon: '👥',
    title: 'Kundenverwaltung',
    description: 'Datenschutz & Auskunftsbegehren verwalten',
    href: '/admin/kunden/datenschutz',
    actionLabel: 'Datenschutz & Auskunftsbegehren'
  },
  {
    icon: '🛍️',
    title: 'Onlineshop',
    description: 'Digitale und physische Produkte verwalten'
  },
  {
    icon: '📦',
    title: 'Bestellungen',
    description: 'Digitale Bestellanfragen bearbeiten',
    href: '/admin/bestellungen'
  },
  {
    icon: '🧾',
    title: 'Rechnungen & Finanzen',
    description: 'Rechnungen und Zahlungen verwalten'
  },
  {
    icon: '🎧',
    title: 'Meditationsbibliothek',
    description: 'Aufnahmen und Insight-Timer-Hörproben verwalten',
    href: '/admin/audio'
  },
  {
    icon: '💚',
    title: 'Mitgliederbereich',
    description: 'Kompass, Audiothek und Lernwelt öffnen',
    href: '/mitglieder'
  },
  {
    icon: '💚',
    title: 'Mitgliedschaftspakete',
    description: 'Pakete und zugehörige Freischaltungen verwalten',
    href: '/admin/mitgliedschaften'
  },
  {
    icon: '✉️',
    title: 'Einladungen',
    description: 'Einmalcodes für den Mitgliederbereich erstellen und widerrufen',
    href: '/admin/einladungen'
  },
  {
    icon: '📚',
    title: 'Lernwelt',
    description: 'Kurse, Arbeitsbücher, Lernmaterialien und Freischaltungen verwalten',
    href: '/admin/kursmaterial'
  },
  {
    icon: '🌿',
    title: 'Kompass',
    description: 'Fragen, Themen und Empfehlungen bearbeiten',
    href: '/admin/natur-kompass'
  },
  {
    icon: '💬',
    title: 'Forum',
    description: 'Themengruppen, Beiträge und Antworten verwalten',
    href: '/admin/community'
  },
  {
    icon: '✉️',
    title: 'E-Mail-Verwaltung & Automatisierungen',
    description: 'Kunden-E-Mails gestalten und Versandabläufe vorbereiten',
    href: '/admin/e-mail'
  },
  {
    icon: '✦',
    title: 'KI-Unternehmenszentrale',
    description: 'KI-Team, Anbieter und Modellvergleich verwalten',
    href: hubPath
  },
  {
    icon: '📊',
    title: 'Statistiken',
    description: 'Besucher, Umsatz und Buchungen auswerten'
  },
  {
    icon: '🔗',
    title: 'Schnittstellen',
    description: 'Stripe (inkl. TWINT), Bexio und Brevo verbinden'
  },
  {
    icon: '⚙️',
    title: 'Einstellungen',
    description: 'Allgemeine Systemeinstellungen'
  }
];

export function getAdminSection(path: string) {
  for (const group of [websiteAdmin, offerAdmin]) {
    if (path === group.href) return { group, active: group.href };
    const active = group.sections.reduce<AdminSection | null>((current, item) => {
      const matches = path === item.href || path.startsWith(`${item.href}/`);
      return matches && (!current || item.href.length > current.href.length) ? item : current;
    }, null);
    if (active) return { group, active: active.href };
  }
  const module = adminModules.find(item => item.href?.startsWith('/admin/')
    && (path === item.href || path.startsWith(`${item.href}/`)));
  if (module?.href) {
    return { group: { ...module, href: module.href, sections: [] }, active: module.href };
  }
  return null;
}
