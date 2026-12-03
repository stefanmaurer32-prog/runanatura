
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import './admin.css';

export const dynamic = 'force-dynamic';

type AdminModule = {
  icon: string;
  title: string;
  description: string;
  href?: string;
};

const modules: AdminModule[] = [
  {
    icon: '🌐',
    title: 'Webseitenverwaltung',
    description: 'Seiten, Texte und Inhalte bearbeiten',
    href: '/admin/webseiten'
  },
  {
    icon: '🖼️',
    title: 'Medienbibliothek',
    description: 'Bilder, Videos und Dokumente verwalten',
    href: '/admin/medien'
  },
  {
    icon: '🎨',
    title: 'Designverwaltung',
    description: 'Logo, Hintergrund, Farben und Schriften bearbeiten',
    href: '/admin/design'
  },
  {
    icon: '☰',
    title: 'Menüverwaltung',
    description: 'Menüpunkte erstellen, bearbeiten und sortieren',
    href: '/admin/menue'
  },
  {
    icon: '🌿',
    title: 'Coaching & Workshops',
    description: 'Angebote, Preise und Buchungseinstellungen verwalten',
    href: '/admin/angebote'
  },
  {
    icon: '📅',
    title: 'Terminverwaltung',
    description: 'Einzeltermine und Veranstaltungen planen und verwalten',
    href: '/admin/termine'
  },
  {
    icon: '🔁',
    title: 'Terminserien',
    description: 'Wiederkehrende Coachings und Workshops erstellen',
    href: '/admin/termine/serien'
  },
  {
    icon: '§',
    title: 'Rechtliche Dokumente',
    description: 'AGB, Datenschutz und Versionshistorie verwalten',
    href: '/admin/rechtliches'
  },
  {
    icon: '🗓️',
    title: 'Kalender & Buchungen',
    description: 'Kalender, Kundenbuchungen und Wartelisten verwalten'
  },
  {
    icon: '👥',
    title: 'Kundenverwaltung',
    description: 'Kunden und Kontakte verwalten'
  },
  {
    icon: '🛍️',
    title: 'Onlineshop',
    description: 'Digitale und physische Produkte verwalten'
  },
  {
    icon: '📦',
    title: 'Bestellungen',
    description: 'Bestellungen und Versand bearbeiten'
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
    description: 'Natur-Kompass, Audiothek und Kursmaterial öffnen',
    href: '/mitglieder'
  },
  {
    icon: '📚',
    title: 'Kursmaterial',
    description: 'Lernmaterial entwerfen, prüfen und freigeben',
    href: '/admin/kursmaterial'
  },
  {
    icon: '💬',
    title: 'Community',
    description: 'Themengruppen, Beiträge und Antworten verwalten',
    href: '/admin/community'
  },
  {
    icon: '✉️',
    title: 'Newsletter',
    description: 'Newsletter und Abonnenten verwalten'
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

export default async function AdminPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/admin/login');
  }

  const { data: role, error: roleError } =
    await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();

  if (
    roleError ||
    !role ||
    !['admin', 'superadmin'].includes(role.role)
  ) {
    return (
      <section className="rn-admin-denied">

        <h1>Zugriff verweigert</h1>

        <p>
          Du verfügst nicht über die erforderlichen
          Administratorrechte.
        </p>

        <form action={logout}>
          <button
            type="submit"
            className="rn-admin-button"
          >
            Abmelden
          </button>
        </form>

      </section>
    );
  }

  const isSuperadmin =
    role.role === 'superadmin';

  const { data: profile } = await supabase
    .from('profiles')
    .select('first_name')
    .eq('id', user.id)
    .single();

  const name =
    profile?.first_name ||
    user.email?.split('@')[0] ||
    'Administrator';

  const visibleModules: AdminModule[] = [
    ...modules,

    ...(isSuperadmin
      ? [
          {
            icon: '🔐',
            title: 'Benutzer & Zugriffsrechte',
            description:
              'Administratoren und Berechtigungen verwalten'
          }
        ]
      : [])
  ];

  return (
    <div className="rn-admin">

      {/* SEITLICHES ADMINISTRATIONSMENÜ */}

      <aside className="rn-admin-sidebar">

        <img
          src="/images/logo.png"
          alt="RUNA NATURA"
          className="rn-admin-logo"
        />

        <div className="rn-admin-sidebar-title">
          ADMINISTRATION
        </div>

        <Link
          href="/admin"
          className="rn-admin-nav-active"
        >
          🏠 Übersicht
        </Link>

        {visibleModules.map((module) =>

          module.href ? (

            <Link
              key={module.title}
              href={module.href}
              className="rn-admin-nav-item"
              style={{
                textDecoration: 'none',
                cursor: 'pointer',
                display: 'block',
                color: '#293C20',
                fontWeight: 600
              }}
            >
              {module.icon} {module.title}

              <span
                style={{
                  color: '#536B32',
                  marginLeft: '6px'
                }}
              >
                ✓
              </span>

            </Link>

          ) : (

            <span
              key={module.title}
              className="rn-admin-nav-item"
              style={{
                opacity: 0.65,
                cursor: 'default'
              }}
            >
              {module.icon} {module.title}
            </span>

          )

        )}

        <div className="rn-admin-sidebar-bottom">

          <Link href="/">
            🌐 Zur Website
          </Link>

          <form action={logout}>
            <button
              type="submit"
              className="rn-admin-button"
            >
              Abmelden
            </button>
          </form>

        </div>

      </aside>

      {/* HAUPTBEREICH */}

      <section className="rn-admin-content">

        {/* BEGRÜSSUNG */}

        <div className="rn-admin-top">

          <div>

            <h1>
              Willkommen, {name}!
            </h1>

            <p>
              Dein RUNA NATURA Verwaltungsbereich.
            </p>

          </div>

          <span className="rn-admin-role">
            {isSuperadmin
              ? 'Superadmin'
              : 'Administrator'}
          </span>

        </div>

        {/* DATENBANKVERBINDUNG */}

        <div className="rn-admin-connected">
          ✓ Supabase verbunden – Anmeldung und
          Benutzerrolle erfolgreich geprüft.
        </div>

        {/* STATISTIKEN */}

        <div className="rn-admin-stats">

          <article>
            <span>📅 Buchungen</span>
            <strong>–</strong>
          </article>

          <article>
            <span>👥 Kunden</span>
            <strong>–</strong>
          </article>

          <article>
            <span>📦 Bestellungen</span>
            <strong>–</strong>
          </article>

          <article>
            <span>💰 Umsatz</span>
            <strong>–</strong>
          </article>

        </div>

        {/* VERWALTUNGSBEREICHE */}

        <h2>Verwaltungsbereiche</h2>

        <div className="rn-admin-grid">

          {visibleModules.map((module) => (

            <article
              key={module.title}
              className="rn-admin-card"
            >

              <div className="rn-admin-icon">
                {module.icon}
              </div>

              <h3>
                {module.title}
              </h3>

              <p>
                {module.description}
              </p>

              {module.href ? (

                <>

                  <span
                    className="rn-admin-status"
                    style={{
                      background: '#E5E9D8',
                      color: '#536B32'
                    }}
                  >
                    ✓ Verfügbar
                  </span>

                  <Link
                    href={module.href}
                    className="rn-admin-button"
                    style={{
                      display: 'block',
                      textAlign: 'center',
                      textDecoration: 'none',
                      marginTop: '15px',
                      padding: '12px 18px',
                      borderRadius: '25px',
                      background: '#536B32',
                      color: '#FFFFFF'
                    }}
                  >
                    Öffnen →
                  </Link>

                </>

              ) : (

                <span className="rn-admin-status">
                  In Vorbereitung
                </span>

              )}

            </article>

          ))}

        </div>

        {/* ADMIN FOOTER */}

        <div className="rn-admin-footer">
          RUNA NATURA · Zurück zu dir.
        </div>

      </section>

    </div>
  );
}

/* ABMELDEN */

async function logout() {
  'use server';

  const supabase = await createClient();

  await supabase.auth.signOut();

  redirect('/admin/login');
}
