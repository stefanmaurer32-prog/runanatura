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

export function getAdminSection(path: string) {
  for (const group of [websiteAdmin, offerAdmin]) {
    if (path === group.href) return { group, active: group.href };
    const active = group.sections.reduce<AdminSection | null>((current, item) => {
      const matches = path === item.href || path.startsWith(`${item.href}/`);
      return matches && (!current || item.href.length > current.href.length) ? item : current;
    }, null);
    if (active) return { group, active: active.href };
  }
  return null;
}
