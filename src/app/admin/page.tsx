
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { adminModules, type AdminModule } from './admin-sections';
import styles from './admin-sections.module.css';
import './admin.css';

export const dynamic = 'force-dynamic';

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
    ...adminModules,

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
          className={`rn-admin-nav-item ${styles.navLink}`}
          aria-current="page"
        >
          🏠 Übersicht
        </Link>

        {visibleModules.map((module) =>

          module.href ? (

            <Link
              key={module.title}
              href={module.href}
              className={`rn-admin-nav-item ${styles.navLink}`}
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
              className={`rn-admin-nav-item ${styles.navLink}`}
              aria-disabled="true"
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
            <span>👥 Kunden</span>
            <strong>–</strong>
          </article>

          <article>
            <Link href="/admin/bestellungen">📦 Bestellanfragen</Link>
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
                    {module.actionLabel ?? 'Öffnen →'}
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
