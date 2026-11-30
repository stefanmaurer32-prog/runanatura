
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '../../../lib/supabase/server';

export const dynamic = 'force-dynamic';

async function requireAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  const { data: role } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single();

  if (!role || !['admin', 'superadmin'].includes(role.role)) {
    redirect('/admin');
  }

  return supabase;
}

async function createPage(formData: FormData) {
  'use server';

  const supabase = await requireAdmin();

  const title = String(formData.get('title') || '').trim();
  const slug = String(formData.get('slug') || '')
    .trim()
    .toLowerCase();

  if (!title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    redirect('/admin/webseiten?error=invalid');
  }

  const { error } = await supabase
    .from('cms_pages')
    .insert({
      title,
      slug,
      status: 'draft',
    });

  if (error) {
    redirect('/admin/webseiten?error=create');
  }

  revalidatePath('/admin/webseiten');
  redirect('/admin/webseiten?success=1');
}

async function updatePage(formData: FormData) {
  'use server';

  const supabase = await requireAdmin();

  const id = String(formData.get('id') || '');
  const title = String(formData.get('title') || '').trim();
  const seoTitle = String(formData.get('seo_title') || '');
  const seoDescription = String(
    formData.get('seo_description') || ''
  );

  if (!id || !title) {
    redirect('/admin/webseiten?error=invalid');
  }

  const { error } = await supabase
    .from('cms_pages')
    .update({
      title,
      seo_title: seoTitle,
      seo_description: seoDescription,
    })
    .eq('id', id);

  if (error) {
    redirect('/admin/webseiten?error=update');
  }

  revalidatePath('/admin/webseiten');
  redirect('/admin/webseiten?success=1');
}

async function archivePage(formData: FormData) {
  'use server';

  const supabase = await requireAdmin();
  const id = String(formData.get('id') || '');

  const { error } = await supabase
    .from('cms_pages')
    .update({ status: 'archived' })
    .eq('id', id);

  if (error) {
    redirect('/admin/webseiten?error=archive');
  }

  revalidatePath('/admin/webseiten');
  redirect('/admin/webseiten?success=1');
}

export default async function WebseitenPage({
  searchParams,
}: {
  searchParams: Promise<{
    success?: string;
    error?: string;
  }>;
}) {
  const supabase = await requireAdmin();
  const params = await searchParams;

  const { data: pages, error } = await supabase
    .from('cms_pages')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true });

  const inputStyle = {
    width: '100%',
    padding: '12px',
    border: '1px solid #B6C0A1',
    borderRadius: '10px',
    background: '#FFFFFF',
    marginBottom: '15px',
    boxSizing: 'border-box' as const,
  };

  const cardStyle = {
    background: '#FFFFFF',
    border: '1px solid #B6C0A1',
    borderRadius: '20px',
    padding: '25px',
    marginBottom: '25px',
  };

  return (
    <section
      style={{
        maxWidth: '1200px',
        margin: '30px auto',
        padding: '20px',
        color: '#293C20',
      }}
    >
      <Link href="/admin">
        ← Zurück zur Administration
      </Link>

      <h1>Webseitenverwaltung</h1>

      <p>
        Verwalte die Seiten und SEO-Einstellungen
        von RUNA NATURA.
      </p>

      {params.success && (
        <div
          role="status"
          style={{
            padding: '15px',
            background: '#E5E9D8',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          Änderungen erfolgreich gespeichert.
        </div>
      )}

      {(params.error || error) && (
        <div
          role="alert"
          style={{
            padding: '15px',
            background: '#FCE8E8',
            color: '#A33B3B',
            borderRadius: '12px',
            marginBottom: '20px',
          }}
        >
          Die Aktion konnte nicht ausgeführt werden.
          Bitte überprüfe deine Eingaben.
        </div>
      )}

      <div style={cardStyle}>
        <h2>Neue Webseite erstellen</h2>

        <form action={createPage}>
          <label>Seitentitel</label>

          <input
            name="title"
            placeholder="Zum Beispiel: Meditationen"
            required
            style={inputStyle}
          />

          <label>URL / Seitenname</label>

          <input
            name="slug"
            placeholder="meditationen"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            required
            style={inputStyle}
          />

          <button className="btn" type="submit">
            + Webseite erstellen
          </button>
        </form>
      </div>

      <h2>Bestehende Webseiten ({pages?.length || 0})</h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: '20px',
        }}
      >
        {pages?.map((page) => (
          <article key={page.id} style={cardStyle}>
            <h3>{page.title}</h3>

            <p style={{ color: '#536B32' }}>
              {page.slug === '/' ? '/' : `/${page.slug}`}
            </p>

            <span
              style={{
                display: 'inline-block',
                background: '#E5E9D8',
                padding: '7px 15px',
                borderRadius: '20px',
                fontSize: '12px',
                marginBottom: '20px',
              }}
            >
              {page.status === 'published'
                ? 'Veröffentlicht'
                : page.status === 'archived'
                ? 'Archiviert'
                : 'Entwurf'}
            </span>

            <form action={updatePage}>
              <input
                type="hidden"
                name="id"
                value={page.id}
              />

              <label>Seitentitel</label>

              <input
                name="title"
                defaultValue={page.title}
                required
                style={inputStyle}
              />

              <label>SEO-Titel</label>

              <input
                name="seo_title"
                defaultValue={page.seo_title || ''}
                maxLength={70}
                style={inputStyle}
              />

              <label>SEO-Beschreibung</label>

              <textarea
                name="seo_description"
                defaultValue={page.seo_description || ''}
                rows={4}
                maxLength={170}
                style={inputStyle}
              />

              <button className="btn" type="submit">
                Speichern
              </button>
            </form>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '15px',
                marginTop: '20px',
                alignItems: 'center',
              }}
            >
              {page.status !== 'archived' && (
                <form action={archivePage}>
                  <input
                    type="hidden"
                    name="id"
                    value={page.id}
                  />

                  <button
                    type="submit"
                    style={{
                      background: 'transparent',
                      border: '1px solid #98603C',
                      color: '#98603C',
                      padding: '10px 18px',
                      borderRadius: '20px',
                      cursor: 'pointer',
                    }}
                  >
                    Archivieren
                  </button>
                </form>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
