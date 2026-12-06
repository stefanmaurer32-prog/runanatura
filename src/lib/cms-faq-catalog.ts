export function publishedFaqQuestions(sections: unknown) {
  if (!Array.isArray(sections)) return [];
  return sections.flatMap(section => {
    if (section?.section_type !== 'faq' || section.visible === false ||
      typeof section.id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(section.id) ||
      typeof section.title !== 'string' || !section.title.trim() ||
      typeof section.content !== 'string' || !section.content.trim()) return [];
    return [{
      id: section.id as string, title: section.title as string, content: section.content as string,
      button_text: typeof section.button_text === 'string' ? section.button_text : null,
      button_url: typeof section.button_url === 'string' ? section.button_url : null,
    }];
  });
}
