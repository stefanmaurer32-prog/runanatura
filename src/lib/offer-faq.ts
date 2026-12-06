export function offerFaqQuestions(sections: readonly unknown[], slug: string) {
  const path = `/angebote/${slug}`;
  return sections.flatMap(section => {
    if (!section || typeof section !== 'object') return [];
    const { section_type, subtitle, visible, id, title, content, sort_order } = section as Record<string, unknown>;
    if (section_type !== 'faq' || visible === false || typeof subtitle !== 'string' || subtitle.trim() !== path
        || typeof id !== 'string' || !id || typeof title !== 'string' || !title.trim()
        || typeof content !== 'string' || !content.trim()) return [];
    return [{ id, question: title, answer: content, order: typeof sort_order === 'number' ? sort_order : 0 }];
  }).sort((a, b) => a.order - b.order);
}
