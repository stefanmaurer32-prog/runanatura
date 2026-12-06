export function memberCourseLessonHref(slug: string, lessonId: string, anchor: 'lektionsinhalt' | 'praxisuebung' | `tabelle-${string}` = 'lektionsinhalt'): `/mitglieder/kursmaterial/${string}` {
  return `/mitglieder/kursmaterial/${slug}?lektion=${encodeURIComponent(lessonId)}#${anchor}`;
}
