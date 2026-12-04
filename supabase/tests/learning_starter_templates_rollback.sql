begin;
do $verify$
declare
  keys text[] := array['self','group','one-to-one','nature','meditation','growth','year','workbook',
    'days-7','days-14','days-21','days-30'];
  slugs text[] := array(select md5('runa-learning-template-v1/'||key)::uuid::text from unnest(keys) as k(key));
  length integer;
  lessons integer;
begin
  if (select count(*) from public.runa_course_drafts where slug=any(slugs) and is_template)<>12
     or exists (select 1 from public.runa_course_publications where slug=any(slugs)) then
    raise exception 'Missing starter templates or a published starter entry';
  end if;
  foreach length in array array[7,14,21,30] loop
    select jsonb_array_length(jsonb_path_query_array(d.curriculum,'$[*].lessons[*]')) into lessons
    from public.runa_course_drafts d where d.slug=md5('runa-learning-template-v1/days-'||length)::uuid::text;
    if lessons is distinct from length then raise exception 'Wrong number of daily lessons'; end if;
  end loop;
  if exists (
    select 1 from public.runa_course_drafts d,
      lateral jsonb_path_query(d.curriculum,'$[*].lessons[*]') as l(data)
    where d.slug=any(slugs) and (
      coalesce(l.data->>'title','')='' or coalesce(l.data->>'text','')='' or coalesce(l.data->>'exercise','')=''
    )
  ) then raise exception 'A template lesson is incomplete'; end if;
  if not exists (select 1 from public.runa_course_drafts where slug=md5('runa-learning-template-v1/workbook')::uuid::text and is_workbook)
  then raise exception 'The workbook format was not preserved'; end if;
end;
$verify$;
select 'Twelve private learning templates, daily schedules and exercise contents passed' as result;
rollback;
