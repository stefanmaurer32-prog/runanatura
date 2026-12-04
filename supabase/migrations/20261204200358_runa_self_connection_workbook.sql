-- Redaktionelle Erstfassung. Die Kurse werden ausschliesslich als private Entwürfe angelegt.
with modules(number,title) as (
  values
    (1,'Ankommen bei dir'),(2,'Deine Bedürfnisse erkennen'),(3,'Alte Muster loslassen'),
    (4,'Deine innere Stärke entdecken'),(5,'Die Natur als Kraftquelle'),(6,'Dein neuer Weg')
),
worksheets(module,title,body,exercise) as (
  values
    (1,'Meine Standortbestimmung','Nimm zwei Situationen aus der letzten Woche in den Blick. Benenne zuerst, was geschehen ist, und anschliessend, wie du es erlebt hast.',
      'Situation A · Ereignis, Gefühl und Bedürfnis. Situation B · Ereignis, Gefühl und Bedürfnis. Mein Wunsch für diesen Kurs in einem Satz.'),
    (2,'Bedürfnisse und Grenzen','Wähle eine Alltagssituation, in der du dir mehr Klarheit wünschst. Prüfe, welche Bedürfnisse dazu beitragen.',
      'Was geschah? Was möchte ich für mich berücksichtigen? Welches Signal nehme ich wahr? Wie lautet mein konkreter Satz?'),
    (3,'Mein Musterprotokoll','Beschreibe eine wiederkehrende Reaktion und erprobe eine kleine Veränderung. Nutze dieselben Felder nach einem weiteren Versuch.',
      'Auslöser. Meine vertraute Reaktion. Kurzfristiger Nutzen. Längerfristige Folge. Mein Wenn-dann-Satz. Beobachtung nach dem Versuch.'),
    (4,'Meine Ressourcenkarte','Sammle Beispiele aus deinem Leben, auf die du heute zurückgreifen kannst.',
      'Eine Fähigkeit. Eine Person. Ein Ort. Eine Gewohnheit. Welche beiden Ressourcen brauche ich für meine nächste konkrete Situation?'),
    (5,'Ein Blatt für mein Naturtagebuch','Wähle einen zugänglichen Ort und beobachte dort einige Minuten. Nutze dieselbe Vorlage bei einem späteren Besuch erneut.',
      'Datum und Ort. Drei Sinnesbeobachtungen. Ein Gefühl. Ein Detail, das ich beim nächsten Mal genauer beobachten möchte.'),
    (6,'Mein Plan für vier Wochen','Wähle eine Übung oder Gewohnheit, die du im Alltag weiterführen möchtest. Lege einen Zeitpunkt für den Rückblick fest.',
      'Mein Ziel. Erste Handlung, Ort und Zeit. Unterstützung. Woche zwei und drei · Was passt und was ändere ich? Woche vier · Was möchte ich beibehalten?')
)
insert into public.runa_course_drafts(slug,title,summary,body,curriculum,is_workbook)
values (
  md5('runa-learning-self-connection-v1/workbook')::uuid::text,
  'Zurück zu dir – Mein Arbeitsbuch',
  'Sechs private Arbeitsblätter zur Reise zu mehr Selbstverbundenheit.',
  'Nutze das Arbeitsbuch parallel zum Kurs. Die persönlichen Antworten bleiben in deinem Konto. Du kannst die Blätter auch ausdrucken und handschriftlich ausfüllen.',
  (select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'title',m.title,'lessons',jsonb_build_array(
    jsonb_build_object('id',gen_random_uuid(),'title',w.title,'minutes',10,'text',w.body,'exercise',w.exercise)
  )) order by m.number) from modules m join worksheets w on w.module=m.number),
  true
)
on conflict(slug) do nothing;
