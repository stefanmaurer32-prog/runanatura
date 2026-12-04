begin;
do $verify$
declare
  course text := md5('runa-learning-self-connection-v1/course')::uuid::text;
  workbook text := md5('runa-learning-self-connection-v1/workbook')::uuid::text;
  course_structure jsonb;
  workbook_structure jsonb;
begin
  select curriculum into course_structure from public.runa_course_drafts
    where slug=course and not is_workbook and not is_template;
  select curriculum into workbook_structure from public.runa_course_drafts
    where slug=workbook and is_workbook and not is_template;
  if jsonb_array_length(course_structure) is distinct from 6
     or jsonb_array_length(workbook_structure) is distinct from 6
     or jsonb_array_length(jsonb_path_query_array(course_structure,'$[*].lessons[*]')) is distinct from 12
     or jsonb_array_length(jsonb_path_query_array(workbook_structure,'$[*].lessons[*]')) is distinct from 6 then
    raise exception 'Missing modules, course lessons or worksheets';
  end if;
  if exists(select 1 from public.runa_course_publications where slug in (course,workbook)) then
    raise exception 'An editorial draft is already published';
  end if;
  if (select count(*) from jsonb_path_query(course_structure,'$[*].lessons[*]') lesson
      where lesson->>'title' like 'Meditationstext zur Aufnahme%' and lesson->>'text' like '%Sekunden Stille%')<>2 then
    raise exception 'Missing full recording scripts';
  end if;
  if exists(
    select 1 from jsonb_path_query(jsonb_build_array(course_structure,workbook_structure),'$[*][*].lessons[*]') lesson
    where coalesce(lesson->>'text','')='' or coalesce(lesson->>'exercise','')=''
  ) then raise exception 'A prepared lesson or worksheet is incomplete'; end if;
end;
$verify$;
select 'Six private modules, twelve lessons, six worksheets and both recordings scripts passed' as result;
rollback;
