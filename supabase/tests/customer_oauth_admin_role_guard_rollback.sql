-- Run against a disposable database with synthetic admin and member role fixtures.
begin;
set local role authenticated;

do $$
begin
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2","amr":[{"method":"password"},{"method":"totp"}]}', true);
  if public.is_admin() is not true then
    raise exception 'Password and TOTP stopped working for admin';
  end if;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2","amr":[{"method":"oauth"},{"method":"totp"}]}', true);
  if public.is_admin() is not false then
    raise exception 'OAuth session inherited admin privileges';
  end if;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1","amr":["oauth"]}', true);
  if public.is_admin() is not false then
    raise exception 'Legacy OAuth method list inherited admin privileges';
  end if;

  perform set_config('request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2","amr":[{"method":"password"}]}', true);
  if public.is_admin() is not false then
    raise exception 'A customer received admin privileges';
  end if;
end;
$$;

rollback;
