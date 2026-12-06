insert into public.runa_email_templates (segment, event_key, purpose, draft)
select 'eigene', 'privacy_report_customer', 'transactional',
  pg_catalog.jsonb_build_object(
    'title', 'Datenschutz: Begleitmail zur Auskunft',
    'subject', 'Deine Datenauskunft von Runa Natura',
    'body', E'Wir haben deine Datenauskunft vorbereitet. Die Angaben zum geschützten Zugriff erhältst du mit der Auskunft.\n\nFreundliche Grüsse\nRuna Natura',
    'senderName', 'Runa Natura'
  )
where not exists (
  select 1 from public.runa_email_templates where event_key = 'privacy_report_customer'
);
