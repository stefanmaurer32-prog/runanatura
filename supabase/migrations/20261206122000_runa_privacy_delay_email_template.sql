insert into public.runa_email_templates (segment, event_key, purpose, draft)
select 'eigene', 'privacy_delay_customer', 'transactional',
  pg_catalog.jsonb_build_object(
    'title', 'Datenschutz: Mitteilung bei Verzögerung',
    'subject', 'Neue Bearbeitungsfrist für dein Datenschutzbegehren',
    'body', E'Hallo\n\nFür die Bearbeitung deines Datenschutzbegehrens benötigen wir mehr Zeit.\n\n[Verzögerungsdetails]\n\nFreundliche Grüsse\nRuna Natura',
    'senderName', 'Runa Natura'
  )
where not exists (
  select 1 from public.runa_email_templates where event_key = 'privacy_delay_customer'
);
