-- Synthetic fixtures only. Run in a disposable database after the intake migrations.
begin;
select set_config('request.jwt.claims', '{}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on)
values
  ('access', 'Test', 'Offen', 'open@example.invalid', 'public_form', current_date, current_date + 30),
  ('access', 'Test', 'Alt', 'old@example.invalid', 'public_form', current_date, current_date + 30),
  ('access', 'Test', 'Geschlossen', 'closed@example.invalid', 'public_form', current_date, current_date + 30);

update public.runa_privacy_intake_notifications set queued_at = now() - interval '2 days'
where case_id = (select id from public.runa_privacy_cases where contact_email = 'old@example.invalid');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
update public.runa_privacy_cases set status = 'closed' where contact_email = 'closed@example.invalid';

set local role authenticated;
do $$
begin
  begin
    perform public.runa_claim_privacy_intake_delivery(now() - interval '1 day', array['privacy_intake_customer']);
    raise exception 'An authenticated role could claim a message';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role service_role;
do $$
declare
  claimed jsonb;
  admin_message jsonb;
  case_key uuid;
  attempt_key uuid;
  cutoff timestamptz := now() - interval '1 day';
begin
  if jsonb_typeof(public.runa_privacy_intake_delivery_templates()->'templates') <> 'array' then
    raise exception 'Templates response missing';
  end if;
  claimed := public.runa_claim_privacy_intake_delivery(cutoff, array['privacy_intake_customer']);
  if claimed->>'recipient' is distinct from 'open@example.invalid'
    or claimed->>'reference' is null then
    raise exception 'Wrong recipient or missing reference';
  end if;
  case_key := (claimed->>'caseId')::uuid;
  attempt_key := (claimed->>'attemptId')::uuid;
  if public.runa_claim_privacy_intake_delivery(cutoff, array['privacy_intake_customer']) is not null then
    raise exception 'An old, closed or already claimed message was acquired';
  end if;
  if public.runa_finish_privacy_intake_delivery(case_key, 'privacy_intake_customer', gen_random_uuid(), 'accepted', 201, null) then
    raise exception 'A stale worker could finish another attempt';
  end if;
  if not public.runa_finish_privacy_intake_delivery(case_key, 'privacy_intake_customer', attempt_key, 'accepted', 201, null) then
    raise exception 'The accepted result was not saved';
  end if;
  if public.runa_claim_privacy_intake_delivery(cutoff, array['privacy_intake_customer']) is not null then
    raise exception 'An accepted message was acquired again';
  end if;

  admin_message := public.runa_claim_privacy_intake_delivery(cutoff, array['privacy_intake_admin']);
  if admin_message is null or admin_message->>'recipient' is not null then
    raise exception 'Admin message exposed the customer address or was missing';
  end if;
  if not public.runa_finish_privacy_intake_delivery(case_key, 'privacy_intake_admin',
    (admin_message->>'attemptId')::uuid, 'throttled', 429, 60) then
    raise exception 'Could not defer a throttled job';
  end if;
  if public.runa_claim_privacy_intake_delivery(cutoff, array['privacy_intake_admin']) is not null then
    raise exception 'A deferred job was acquired too early';
  end if;
end;
$$;

reset role;
update public.runa_privacy_intake_notifications set next_attempt_at = now() - interval '1 minute'
where delivery_state = 'queued' and next_attempt_at is not null;
set local role service_role;
select public.runa_claim_privacy_intake_delivery(now() - interval '1 day', array['privacy_intake_admin']);
reset role;

update public.runa_privacy_intake_notifications set last_attempt_at = now() - interval '15 minutes'
where delivery_state = 'sending';
set local role service_role;
do $$
begin
  if public.runa_claim_privacy_intake_delivery(now() - interval '1 day', array['privacy_intake_admin']) is not null then
    raise exception 'An interrupted send was automatically repeated';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.runa_privacy_intake_notifications where delivery_state = 'uncertain') <> 1 then
    raise exception 'Interrupted delivery was not flagged as uncertain';
  end if;
end;
$$;
rollback;
