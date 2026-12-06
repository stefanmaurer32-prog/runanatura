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
