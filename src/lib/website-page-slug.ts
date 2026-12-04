export function websitePageSlug(value: string) {
  return value.toLowerCase().trim()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function websiteWorkshopIndex(slug: string) {
  const match = /^workshop-([0-4])$/.exec(slug);
  return match ? Number(match[1]) : null;
}
