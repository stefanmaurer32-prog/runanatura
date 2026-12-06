import { createTextSearch } from './search-text';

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

export function readSeoKeyword(value: unknown) {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().replace(/\s+/g, ' ').slice(0, 120).trim();
  return /[\p{L}\p{N}]/u.test(cleaned) ? cleaned : '';
}

export function seoKeywordMatch(snapshot: unknown, keyword: string) {
  if (!keyword || !snapshot || typeof snapshot !== 'object') return null;
  const { sections } = snapshot as { sections?: unknown };
  const fields = cmsSeoFields(snapshot);
  const matches = createTextSearch(keyword);
  const visibleCopy = Array.isArray(sections) ? sections.flatMap(section => {
    if (!section || typeof section !== 'object' || section.visible === false) return [];
    return [section.title, section.subtitle, section.content, section.button_text].map(text).filter(Boolean);
  }) : null;
  return {
    title: matches(fields.title),
    description: matches(fields.description),
    content: visibleCopy === null ? null : matches(visibleCopy.join(' '))
  };
}
