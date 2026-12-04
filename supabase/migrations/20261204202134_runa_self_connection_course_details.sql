with examples(slug,cover_image,audience,prerequisites) as (
  values
    (md5('runa-learning-self-connection-v1/course')::uuid::text,
      '/images/weg.png',
      'Für Menschen, die ihre Bedürfnisse im Alltag bewusster wahrnehmen und einen eigenen Umgang mit Veränderungen finden möchten.',
      'Du brauchst etwas ungestörte Zeit und eine Möglichkeit, deine Beobachtungen aufzuschreiben. Vorkenntnisse sind nicht nötig.'),
    (md5('runa-learning-self-connection-v1/workbook')::uuid::text,
      '/images/flower.png',
      'Für Teilnehmende des Kurses «Zurück zu dir» und für Menschen, die einzelne Reflexionsübungen selbstständig ausprobieren möchten.',
      'Du kannst die Aufgaben im Mitgliederbereich beantworten oder das Arbeitsbuch für handschriftliche Notizen ausdrucken.')
)
update public.runa_course_drafts as draft
set details=jsonb_build_object(
    'coverImage', examples.cover_image, 'audience', examples.audience, 'prerequisites', examples.prerequisites
  ),
  revision=draft.revision+1
from examples
where draft.slug=examples.slug and draft.revision=1 and draft.details='{}'::jsonb
  and not exists(select 1 from public.runa_course_publications item where item.slug=draft.slug);
