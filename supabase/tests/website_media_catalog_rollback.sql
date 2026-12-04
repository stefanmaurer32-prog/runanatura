begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),
    (member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('runa.media_admin',admin_id::text,true);
  perform set_config('runa.media_member',member_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  admin_id uuid := current_setting('runa.media_admin')::uuid;
  upload_id uuid := gen_random_uuid();
  changed integer;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.media_member'),true);
  if exists(select 1 from public.cms_media where file_url='/images/logo.png') then
    raise exception 'Member can see admin media catalogue metadata';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if (select count(distinct file_url) from public.cms_media where folder='cms-media'
    and file_path=file_url and file_url=any(array[
    '/images/logo.png','/images/background.webp','/images/branch.png','/images/atelier.png',
    '/images/atelier-room.png','/images/weg.png','/images/kreis.png','/images/circle-room.png',
    '/images/bluten.png','/images/wald.png','/images/kraft.png','/images/flower.png',
    '/images/gift.png','/images/method.png','/images/room.png','/images/symbol.png']))<>16 then
    raise exception 'Missing images from website catalogue';
  end if;
  update public.cms_media set title='QA title' where file_url='/images/logo.png' and file_path=file_url;
  get diagnostics changed = row_count;
  if changed<>1 then raise exception 'Original image metadata is not editable or duplicated'; end if;
  delete from public.cms_media where file_url='/images/logo.png' and file_path=file_url;
  get diagnostics changed = row_count;
  if changed<>0 then raise exception 'An original image can be deleted'; end if;

  insert into public.cms_media(id,file_name,file_path,file_url,file_type,folder,uploaded_by)
    values(upload_id,'qa.png',upload_id||'-qa.png','https://example.invalid/'||upload_id,'image/png','cms-media',admin_id);
  delete from public.cms_media where id=upload_id;
  get diagnostics changed = row_count;
  if changed<>1 then raise exception 'An uploaded image can no longer be deleted'; end if;
end;
$verify$;
select 'Website image catalogue, edit, protection and upload behaviour passed' as result;
rollback;
