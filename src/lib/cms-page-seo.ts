export const defaultSiteDescription = 'Naturatelier, Wegbegleitung und Seelenschwestern-Kreis.';

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export function cmsSeoFields(snapshot: unknown) {
  const page = snapshot && typeof snapshot === 'object'
    ? snapshot as { seo_title?: unknown; seo_description?: unknown } : {};
  return { title: text(page.seo_title), description: text(page.seo_description) };
}

export function cmsPageMetadata(snapshot: unknown, fallbackTitle: string) {
  const fields = cmsSeoFields(snapshot);
  return {
    title: fields.title || fallbackTitle,
    description: fields.description || defaultSiteDescription
  };
}

export function duplicateSeoGroups(pages: { slug: string; snapshot: unknown }[]) {
  const groups = { title: new Map<string, string[]>(), description: new Map<string, string[]>() };
  const fields = ['title', 'description'] as const;

  for (const { slug, snapshot } of pages) {
    const values = cmsSeoFields(snapshot);
    for (const field of fields) {
      const key = values[field].normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('de-CH');
      if (!key) continue;
      const slugs = groups[field].get(key) ?? [];
      slugs.push(slug);
      groups[field].set(key, slugs);
    }
  }

  function bySlug(group: Map<string, string[]>) {
    return new Map([...group.values()]
      .filter(slugs => slugs.length > 1)
      .flatMap(slugs => slugs.map(slug => [slug, slugs] as const)));
  }

  return { title: bySlug(groups.title), description: bySlug(groups.description) };
}
