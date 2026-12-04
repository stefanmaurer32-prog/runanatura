create table public.runa_email_templates (
  id uuid primary key default gen_random_uuid(),
  segment text not null check (segment in ('kurse','shop','mitglieder','coaching','eigene')),
  event_key text check (event_key ~ '^[a-z0-9_]{1,60}$'),
  purpose text not null default 'transactional' check (purpose in ('transactional','marketing')),
  draft jsonb not null check (
    jsonb_typeof(draft) = 'object' and length(draft::text) <= 50000
    and draft ?& array['title','subject','body']
    and jsonb_typeof(draft->'title') = 'string' and length(draft->>'title') between 1 and 120
    and jsonb_typeof(draft->'subject') = 'string' and length(draft->>'subject') <= 180
    and jsonb_typeof(draft->'body') = 'string' and length(draft->>'body') <= 16000
  ),
  released jsonb check (jsonb_typeof(released) = 'object' and length(released::text) <= 50000),
  revision integer not null default 1 check (revision > 0),
  trashed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (trashed_at is null or released is null)
);

create table public.runa_email_template_versions (
  template_id uuid not null references public.runa_email_templates(id) on delete cascade,
  revision integer not null check (revision > 0),
  draft jsonb not null,
  saved_at timestamptz not null default now(),
  primary key (template_id, revision)
);

alter table public.runa_email_templates enable row level security;
alter table public.runa_email_template_versions enable row level security;
revoke all on public.runa_email_templates, public.runa_email_template_versions from public, anon, authenticated, service_role;
grant select on public.runa_email_templates, public.runa_email_template_versions to authenticated;
grant insert (segment,event_key,purpose,draft), update (draft,released,trashed_at) on public.runa_email_templates to authenticated;

create policy runa_email_templates_admin_read on public.runa_email_templates for select to authenticated
  using ((select public.is_admin()));
create policy runa_email_templates_admin_create on public.runa_email_templates for insert to authenticated
  with check ((select public.is_admin()));
create policy runa_email_templates_admin_edit on public.runa_email_templates for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy runa_email_template_versions_admin_read on public.runa_email_template_versions for select to authenticated
  using ((select public.is_admin()));

create function runa_member_access.bump_email_template_revision()
returns trigger
language plpgsql security invoker set search_path = ''
as $function$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$function$;
create function runa_member_access.record_email_template_version()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' or new.draft is distinct from old.draft then
    insert into public.runa_email_template_versions(template_id,revision,draft)
    values (new.id,new.revision,new.draft);
  end if;
  return new;
end;
$function$;
revoke all on function runa_member_access.bump_email_template_revision(), runa_member_access.record_email_template_version()
  from public, anon, authenticated, service_role;

create trigger runa_email_template_revision before update on public.runa_email_templates
  for each row execute function runa_member_access.bump_email_template_revision();
create trigger runa_email_template_version after insert or update of draft on public.runa_email_templates
  for each row execute function runa_member_access.record_email_template_version();

-- Starter templates are drafts. No sender, automation or delivery is enabled.
insert into public.runa_email_templates (segment,event_key,purpose,draft)
select segment,event_key,purpose,jsonb_build_object(
  'title',title,'subject',subject,'preheader',preheader,'senderName','Fabienne von Runa Natura','showLogo',true,
  'body',E'Hallo {{vorname}}\n\n'||message||E'\n\nVon Herzen\nFabienne\n\nRuna Natura – Zurück zu dir.'
)
|| case event_key
  when 'kurs_google_bewertung' then jsonb_build_object('buttonLabel','Auf Google bewerten','buttonUrl','{{google_bewertungslink}}')
  when 'kurs_teilnahmedank' then jsonb_build_object('buttonLabel','Mein Dankeschön öffnen','buttonUrl','{{dankeschoen_link}}')
  else '{}'::jsonb
end
from (values
  ('kurse','kurs_buchung','transactional','Buchungsbestätigung','Dein Platz bei {{kursname}} ist gebucht','Deine Buchung auf einen Blick',
    E'Danke für deine Buchung. Dein Platz bei {{kursname}} ist für dich bestätigt.\n\nWir treffen uns am {{kursdatum}} um {{kurszeit}} in {{kursort}}. Alles Weitere findest du in deinem Konto.\n\n{{kundenkonto}}'),
  ('kurse','kurs_zahlung','transactional','Zahlungsbestätigung','Danke für deine Zahlung für {{kursname}}','Wir haben deine Zahlung erhalten',
    'Deine Zahlung über {{betrag}} für {{kursname}} ist angekommen. Ich freue mich auf unsere gemeinsame Zeit am {{kursdatum}}.'),
  ('kurse','kurs_zahlung_offen','transactional','Zahlungserinnerung','Deine Zahlung für {{kursname}} ist noch offen','Hier findest du den Zahlungslink',
    E'Für {{kursname}} ist die Zahlung über {{betrag}} noch offen. Falls du sie bereits veranlasst hast, kannst du diese Nachricht ignorieren.\n\n{{zahlungslink}}'),
  ('kurse','kurs_erinnerung','transactional','Kurserinnerung','Dein Kurs bei Runa Natura steht bevor 🌿','Datum, Uhrzeit, Ort und Vorbereitung',
    E'Schon bald ist es so weit! Ich freue mich sehr, dich bei {{kursname}} begrüssen zu dürfen.\n\nHier findest du nochmals alle wichtigen Informationen:\n\nDatum: {{kursdatum}}\nUhrzeit: {{kurszeit}}\nOrt: {{kursort}}\n\n{{vorbereitungsinformationen}}\n\nIch freue mich auf unsere gemeinsame Zeit und darauf, dich ein Stück auf deinem persönlichen Weg begleiten zu dürfen.'),
  ('kurse','kurs_durchfuehrung','transactional','Kursdurchführung bestätigt','{{kursname}} findet statt','Die Durchführung ist bestätigt',
    'Unser Kurs kann stattfinden. Ich freue mich, dich am {{kursdatum}} um {{kurszeit}} in {{kursort}} zu begrüssen.'),
  ('kurse','kurs_aenderung','transactional','Kursänderung','Aktualisierte Angaben zu {{kursname}}','Prüfe bitte Datum, Zeit und Ort',
    E'Bei deinem Kurs haben sich Angaben geändert. Aktuell treffen wir uns am {{kursdatum}} um {{kurszeit}} in {{kursort}}.\n\n{{kundenkonto}}'),
  ('kurse','kurs_verschiebung','transactional','Kursverschiebung','Ein neuer Termin für {{kursname}}','Der neue Termin steht fest',
    'Ich habe {{kursname}} verschoben. Der neue Termin ist am {{kursdatum}} um {{kurszeit}} in {{kursort}}. Melde dich gern, wenn der neue Termin für dich schwierig ist.'),
  ('kurse','kurs_absage','transactional','Kursabsage','Eine wichtige Information zu deinem gebuchten Kurs','Hinweise zu deiner Buchung',
    E'Leider kann {{kursname}} am {{kursdatum}} nicht stattfinden. Das tut mir leid.\n\n{{rueckerstattungsinformationen}}\n\n{{alternative_kursangebote}}\n\nDanke für dein Verständnis. Ich würde mich freuen, dich bei einer anderen Gelegenheit zu begrüssen.'),
  ('kurse','kurs_absage_mindestanzahl','transactional','Kursabsage bei zu wenigen Anmeldungen','Eine wichtige Information zu deinem gebuchten Kurs','Informationen zur Absage und zu deiner Buchung',
    E'Leider haben sich für {{kursname}} am {{kursdatum}} nicht genügend Teilnehmer angemeldet. Deshalb kann der Kurs zum geplanten Zeitpunkt nicht stattfinden.\n\nIch bedauere sehr, dass unsere gemeinsame Zeit nicht wie vorgesehen stattfinden kann.\n\n{{rueckerstattungsinformationen}}\n\nVielleicht findest du unter meinen weiteren Angeboten einen passenden Kurs für dich:\n\n{{alternative_kursangebote}}\n\nVielen Dank für dein Verständnis und dein Vertrauen. Ich würde mich sehr freuen, dich bei einer anderen Gelegenheit begrüssen zu dürfen.'),
  ('kurse','warteliste_bestaetigt','transactional','Wartelistenbestätigung','Du stehst auf der Warteliste für {{kursname}}','Deine Wartelistenanmeldung ist eingetragen',
    'Für {{kursname}} sind derzeit alle Plätze vergeben. Dein Eintrag auf der Warteliste ist bestätigt. Sobald ein Platz für dich frei wird, melden wir uns.'),
  ('kurse','warteliste_platz','transactional','Platz verfügbar','Ein Platz ist für dich frei geworden 🌿','Deine persönliche Reservierungsfrist',
    E'Ich habe eine schöne Nachricht für dich: Bei {{kursname}} ist ein Platz frei geworden.\n\nDa du auf der Warteliste stehst, möchte ich dir die Möglichkeit geben, diesen Platz zu buchen.\n\nDein Platz bleibt bis zum {{reservierungsfrist}} für dich reserviert.\n\nHier kannst du deinen Platz bestätigen:\n\n{{buchungslink}}\n\nSolltest du nicht teilnehmen können, kannst du den Platz gerne über folgenden Link freigeben:\n\n{{absagelink}}\n\nIch freue mich, wenn du dabei bist.'),
  ('kurse','warteliste_erinnerung','transactional','Erinnerung an die Nachrückfrist','Dein reservierter Platz bei {{kursname}}','Deine Frist endet bald',
    E'Dein Platz bleibt bis zum {{reservierungsfrist}} für dich reserviert. Wenn du dabei sein möchtest, bestätige ihn bitte bis dahin.\n\n{{buchungslink}}'),
  ('kurse','warteliste_angenommen','transactional','Nachrückbestätigung','Dein Platz bei {{kursname}} ist bestätigt','Wir freuen uns, dass du nachrückst',
    'Schön, dass es geklappt hat. Wir haben deinen Platz bestätigt und treffen uns am {{kursdatum}} um {{kurszeit}} in {{kursort}}.'),
  ('kurse','warteliste_frist','transactional','Nachrückfrist abgelaufen','Deine Reservierungsfrist für {{kursname}} ist abgelaufen','Der reservierte Platz wurde freigegeben',
    'Die Frist für die Annahme des Platzes ist abgelaufen. Wenn du weiterhin Interesse hast, findest du hier die aktuellen Möglichkeiten. {{kundenkonto}}'),
  ('kurse','kurs_material','transactional','Kursunterlagen','Deine Unterlagen zu {{kursname}} sind bereit','Lade deine Kursunterlagen herunter',
    E'Du findest die Unterlagen zu {{kursname}} über diesen Link. Nimm dir gerne Zeit, sie in Ruhe anzusehen.\n\n{{downloadlink}}'),
  ('kurse','kurs_danke','transactional','Dankes-E-Mail','Danke für deine Zeit bei {{kursname}}','Ein persönlicher Gruss nach unserem Kurs',
    'Danke, dass du bei {{kursname}} dabei warst. Ich wünsche dir, dass dich etwas aus unserer gemeinsamen Zeit weiter begleitet.'),
  ('kurse','kurs_google_bewertung','marketing','Freiwillige Google-Bewertung','Magst du deine Erfahrung mit Runa Natura teilen?','Eine ehrliche Rückmeldung ist willkommen',
    'Danke, dass du bei {{kursname}} dabei warst. Wenn du magst, erzähle auf Google, wie du deine Zeit bei Runa Natura erlebt hast. Deine ehrliche Rückmeldung hilft anderen, sich ein Bild zu machen. Die Bewertung ist freiwillig.'),
  ('kurse','kurs_teilnahmedank','transactional','Dankeschön für die Teilnahme','Ein kleines Dankeschön für deine Teilnahme','Ein persönlicher Gruss von Fabienne',
    E'Schön, dass du bei {{kursname}} dabei warst. Als Dankeschön für deine Teilnahme schenke ich dir: {{dankeschoen_text}}.\n\nIch wünsche dir viel Freude damit.'),
  ('kurse','kurs_feedback','marketing','Feedbackanfrage','Wie hast du {{kursname}} erlebt?','Deine Rückmeldung ist freiwillig',
    'Wenn du magst, teile deine Erfahrung mit mir. Was hat dir gutgetan und was hättest du dir zusätzlich gewünscht? Eine Antwort auf diese E-Mail genügt.'),
  ('kurse','kurs_empfehlung','marketing','Kursempfehlung','Ein weiterer Impuls für deinen Weg','Entdecke passende Angebote von Runa Natura',
    E'Wenn du das Thema aus {{kursname}} vertiefen möchtest, findest du hier passende weitere Angebote.\n\n{{alternative_kursangebote}}'),
  ('kurse','kurs_teilnahme','transactional','Teilnahmebestätigung','Deine Teilnahmebestätigung für {{kursname}}','Deine Bestätigung steht bereit',
    E'Du hast {{kursname}} abgeschlossen. Deine persönliche Teilnahmebestätigung findest du in deinem Konto.\n\n{{kundenkonto}}'),
  ('shop','shop_bestellung','transactional','Bestellbestätigung','Deine Bestellung {{bestellnummer}} ist angekommen','Danke für deine Bestellung',
    E'Danke für deine Bestellung bei Runa Natura. Die Bestellnummer lautet {{bestellnummer}}. Deine Bestelldetails findest du in deinem Konto.\n\n{{kundenkonto}}'),
  ('shop','shop_zahlung','transactional','Zahlungsbestätigung','Danke für deine Zahlung zu {{bestellnummer}}','Deine Zahlung ist eingegangen',
    'Wir haben deine Zahlung von {{betrag}} für die Bestellung {{bestellnummer}} erhalten. Danke für dein Vertrauen.'),
  ('shop','shop_zahlung_offen','transactional','Zahlungserinnerung','Zahlung zu {{bestellnummer}} noch offen','Dein Zahlungslink zur Bestellung',
    E'Die Zahlung von {{betrag}} für deine Bestellung {{bestellnummer}} ist noch offen. Wenn du sie bereits veranlasst hast, kannst du diese Nachricht ignorieren.\n\n{{zahlungslink}}'),
  ('shop','shop_versand','transactional','Versandbestätigung','Deine Bestellung {{bestellnummer}} ist unterwegs','Dein Paket wurde versendet',
    E'Deine Bestellung ist auf dem Weg. Weitere Angaben findest du in deiner Bestellübersicht.\n\n{{kundenkonto}}'),
  ('shop','shop_abholung','transactional','Abholbestätigung','Deine Bestellung {{bestellnummer}} ist abholbereit','Deine Bestellung liegt zur Abholung bereit',
    E'Du kannst deine Bestellung abholen. Bitte prüfe die Hinweise zur Abholung in deinem Konto.\n\n{{kundenkonto}}'),
  ('shop','shop_download','transactional','Digitale Produkte','Dein Download zu {{bestellnummer}} ist bereit','Hier findest du dein digitales Produkt',
    E'Viel Freude mit deinem digitalen Produkt. Über diesen Link kannst du es herunterladen.\n\n{{downloadlink}}'),
  ('shop','shop_storno','transactional','Bestellstornierung','Deine Bestellung {{bestellnummer}} wurde storniert','Informationen zur Stornierung',
    E'Deine Bestellung {{bestellnummer}} wurde storniert.\n\n{{rueckerstattungsinformationen}}'),
  ('shop','shop_rueckerstattung','transactional','Rückerstattung','Rückerstattung zu {{bestellnummer}}','Deine Rückzahlung wurde veranlasst',
    E'Wir haben die Rückerstattung zu deiner Bestellung eingeleitet.\n\n{{rueckerstattungsinformationen}}'),
  ('shop','shop_warenkorb','marketing','Warenkorberinnerung','Deine Auswahl bei Runa Natura','Deine Bestellung ist noch offen',
    E'Falls du deine Auswahl noch einmal in Ruhe ansehen möchtest, findest du sie in deinem Konto.\n\n{{kundenkonto}}'),
  ('shop','shop_bewertung','marketing','Produktbewertung','Wie gefällt dir deine Bestellung?','Dein Feedback ist freiwillig',
    'Ich freue mich, wenn du mir erzählst, wie du deine Bestellung erlebt hast. Antworte gerne direkt auf diese E-Mail.'),
  ('shop','shop_wieder_verfuegbar','marketing','Produkt wieder verfügbar','Dein gewünschtes Produkt ist wieder verfügbar','Schau dir die aktuelle Verfügbarkeit an',
    E'Der von dir vorgemerkte Artikel ist wieder erhältlich. Die aktuelle Verfügbarkeit findest du in deinem Konto.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_willkommen','transactional','Willkommens-E-Mail','Willkommen bei Runa Natura 🌿','Dein Raum für persönliches Wachstum',
    E'Schön, dass du da bist. In deinem Konto findest du die Lernwelt, Meditationen und deinen persönlichen Entwicklungsbereich. Entdecke alles in deinem Tempo.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_email_bestaetigen','transactional','E-Mail-Bestätigung','Bestätige deine E-Mail-Adresse','Ein Schritt bis zu deinem Konto',
    E'Bestätige deine E-Mail-Adresse, um dein Runa-Natura-Konto zu aktivieren. Falls du kein Konto erstellt hast, kannst du diese Nachricht ignorieren.\n\n{{bestaetigungslink}}'),
  ('mitglieder','mitglied_passwort','transactional','Passwort zurücksetzen','Setze dein Passwort für Runa Natura zurück','Dein persönlicher Link zum Zurücksetzen',
    E'Über diesen Link kannst du ein neues Passwort wählen. Falls du kein neues Passwort angefordert hast, brauchst du nichts zu tun.\n\n{{passwortlink}}'),
  ('mitglieder','mitglied_premium','transactional','Premium-Mitgliedschaft','Deine Mitgliedschaft ist freigeschaltet','Hier findest du deine Inhalte',
    E'Deine Mitgliedschaft bei Runa Natura ist aktiv. Inhalt und Laufzeit deines Pakets findest du in deinem Konto.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_verlaengert','transactional','Mitgliedschaft verlängert','Deine Mitgliedschaft wurde verlängert','Deine Mitgliedschaft im Überblick',
    E'Danke, dass du weiterhin bei Runa Natura bist. Die neue Laufzeit findest du in deinem Konto.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_ablauf','transactional','Mitgliedschaft läuft ab','Deine Mitgliedschaft endet bald','Prüfe deine Laufzeit im Konto',
    E'Deine Mitgliedschaft läuft demnächst ab. In deinem Konto siehst du das Ablaufdatum und die Möglichkeiten zur Verlängerung.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_kuendigung','transactional','Mitgliedschaft gekündigt','Deine Kündigung wurde erfasst','Das Enddatum steht in deinem Konto',
    E'Wir haben die Kündigung deiner Mitgliedschaft erfasst. Im Konto findest du das Enddatum deines Zugangs. Danke für die gemeinsame Zeit.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_neue_inhalte','marketing','Neue Inhalte','Neues in deiner Runa Lernwelt','Entdecke die neuen Inhalte in deinem Tempo',
    E'In deinem Mitgliederbereich gibt es Neues zu entdecken. Vielleicht findest du heute einen passenden Impuls oder eine Meditation für dich.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_meilenstein','marketing','Persönlicher Meilenstein','Ein Moment zum Innehalten 🌱','Ein neuer Meilenstein wartet in deinem Konto',
    E'Du hast einen persönlichen Meilenstein erreicht. Wenn du magst, nimm dir einen Moment dafür und schau in deine Entwicklung.\n\n{{kundenkonto}}'),
  ('mitglieder','mitglied_geburtstag','marketing','Geburtstagsgrüsse','Alles Liebe zum Geburtstag 🌿','Ein persönlicher Gruss von Fabienne',
    'Ich wünsche dir einen schönen Geburtstag und ein neues Lebensjahr mit vielen Momenten, die dir guttun.'),
  ('coaching','coaching_buchung','transactional','Terminbestätigung','Dein Coachingtermin ist bestätigt','Deine Angaben auf einen Blick',
    'Danke für deine Buchung. Wir treffen uns für {{kursname}} am {{kursdatum}} um {{kurszeit}} in {{kursort}}. Ich freue mich auf dich.'),
  ('coaching','coaching_erinnerung','transactional','Terminerinnerung','Dein Coachingtermin steht bevor','Datum, Uhrzeit und Ort',
    E'Wir treffen uns am {{kursdatum}} um {{kurszeit}} in {{kursort}}.\n\n{{vorbereitungsinformationen}}'),
  ('coaching','coaching_verschiebung','transactional','Terminverschiebung','Dein Coachingtermin wurde verschoben','Hier findest du den neuen Termin',
    'Dein neuer Termin ist am {{kursdatum}} um {{kurszeit}} in {{kursort}}. Bei Fragen kannst du gerne auf diese Nachricht antworten.'),
  ('coaching','coaching_absage','transactional','Terminabsage','Dein Coachingtermin wurde abgesagt','Informationen zur Absage',
    E'Unser Termin am {{kursdatum}} kann leider nicht stattfinden.\n\n{{rueckerstattungsinformationen}}\n\nFür eine neue Terminvereinbarung kannst du gerne antworten.'),
  ('coaching','coaching_vorbereitung','transactional','Vorbereitung','Ein paar Hinweise vor unserem Coaching','So kannst du dich vorbereiten',
    E'Für unser Treffen kannst du dir gerne ein paar Gedanken dazu machen, was dich gerade beschäftigt.\n\n{{vorbereitungsinformationen}}'),
  ('coaching','coaching_nachbereitung','transactional','Nachbereitung','Ein Impuls nach unserem Coaching','Nimm dir Zeit für das, was nachklingt',
    'Danke für unser Gespräch. Vielleicht möchtest du dir festhalten, was dich daraus weiter begleitet. Gib dir Raum dafür, in deinem eigenen Tempo.'),
  ('coaching','coaching_folgetermin','marketing','Folgetermin','Raum für einen weiteren Coachingtermin','Ein Angebot für deinen nächsten Schritt',
    E'Wenn du an unser Gespräch anknüpfen möchtest, kannst du dir hier einen weiteren Termin ansehen.\n\n{{buchungslink}}')
) as seed(segment,event_key,purpose,title,subject,preheader,message);
