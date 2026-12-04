-- Redaktionsvorlagen. Nur eine daraus erstellte Kopie kann veröffentlicht werden.
with formats(key,title,summary,body,chapter,first_title,first_text,first_exercise,last_title,last_text,last_exercise,workbook) as (
  values
    ('self','Selbstlernkurs','Ein Einstieg und ein Transfer in den Alltag.',
      'Arbeite im eigenen Tempo. Halte zu Beginn fest, was du aus dem Kurs in deinen Alltag mitnehmen möchtest.',
      'Lernen und anwenden','Mein Lernziel','Wähle eine konkrete Alltagssituation, an der du etwas verändern möchtest.',
      'Woran wirst du bemerken, dass du etwas gelernt hast?',
      'Ein Schritt für morgen','Übe zunächst kurz und wiederhole die Übung an einem passenden Ort.',
      'Wann und wo willst du den ersten Schritt ausprobieren?',false),
    ('group','Gruppencoaching','Vorbereitung und persönliche Reflexion zur gemeinsamen Sitzung.',
      'Wähle vor dem Gruppentreffen ein konkretes Thema. Du entscheidest selbst, was du in der Runde teilen möchtest.',
      'Vor und nach dem Treffen','Die eigene Frage finden','Schreibe das Thema auf, das dich am meisten beschäftigt. Formuliere es als offene Frage.',
      'Welche Frage möchtest du in die Gruppe mitnehmen?',
      'Erkenntnisse in die Woche mitnehmen','Notiere nach dem Treffen eine Erkenntnis und nimm dir Zeit für einen machbaren nächsten Schritt.',
      'Was möchtest du in der kommenden Woche ausprobieren?',false),
    ('one-to-one','Einzelcoaching','Ein Anliegen vorbereiten und das Gespräch nachbereiten.',
      'Nimm dir vor dem Gespräch ein paar Minuten für dein Anliegen. Die Übungen helfen dir, Beobachtungen und Wünsche zu ordnen.',
      'Mein Gespräch','Anliegen eingrenzen','Beschreibe eine Situation, die du im Coaching besprechen möchtest. Halte zuerst fest, was du beobachtet hast.',
      'Was wäre für dich ein hilfreiches Ergebnis des Gesprächs?',
      'Nach dem Termin','Schreibe auf, was für dich im Gespräch klarer wurde. Entscheide, was du in Ruhe weiterverfolgen möchtest.',
      'Welche kleine Handlung passt jetzt zu dir?',false),
    ('nature','Naturworkshop','Ein Workshop mit Beobachtung im Freien und einem Impuls für danach.',
      'Such dir für die Übung einen zugänglichen und sicheren Naturort. Lass dir Zeit und passe den Weg an deine Möglichkeiten an.',
      'Mit der Natur in Kontakt','Mit allen Sinnen ankommen','Bleib an einem ruhigen Ort stehen. Nimm eine Farbe, ein Geräusch und eine Oberfläche bewusst wahr.',
      'Was hast du bemerkt, das dir sonst entgangen wäre?',
      'Natur in den Alltag holen','Wähle einen Ort in deiner Nähe, an dem du dieselbe Beobachtung wiederholen kannst.',
      'Welcher Naturmoment lässt sich in deine nächste Woche einbauen?',false),
    ('meditation','Meditationskurs','Ein angeleiteter Einstieg und eine kurze regelmässige Praxis.',
      'Beginne mit kurzen, freiwilligen Übungen. Du kannst die Augen offen lassen und jederzeit unterbrechen.',
      'Eine ruhige Praxis aufbauen','Ankommen im Sitzen','Setz dich bequem hin und spüre den Kontakt zum Boden. Lass den Atem in seinem eigenen Tempo kommen und gehen.',
      'Was hilft dir, während der Übung präsent zu bleiben?',
      'Im Alltag innehalten','Wähle einen wiederkehrenden Moment im Alltag. Halte dort kurz inne und spüre, wie du gerade da bist.',
      'An welchen Moment möchtest du deine kurze Praxis knüpfen?',false),
    ('growth','Persönlichkeitsentwicklung','Ein bestehendes Muster wahrnehmen und bewusst Neues ausprobieren.',
      'Beobachte dein Verhalten in einer konkreten Alltagssituation. Wähle anschliessend eine kleine Veränderung, die zu deinen Bedürfnissen passt.',
      'Wahrnehmen und entwickeln','Ein Muster erkennen','Beschreibe, was vor einer vertrauten Reaktion passiert. Unterscheide dabei die Situation von deinen Gedanken dazu.',
      'Welches Bedürfnis könnte hinter deiner Reaktion stehen?',
      'Eine Alternative erproben','Wähle einen Moment, in dem du kurz innehalten und eine andere Reaktion ausprobieren kannst.',
      'Was möchtest du beim nächsten Mal konkret anders tun?',false),
    ('year','Jahresbegleitung','Ein Jahresanliegen festlegen und regelmässig Bilanz ziehen.',
      'Wähle eine Richtung für dein Jahr, die dir persönlich wichtig ist. Greife die zweite Übung zu jedem Jahreszeitenwechsel wieder auf.',
      'Ausrichtung und Rückblick','Mein Jahresanliegen','Sammle drei Dinge, für die du in diesem Jahr mehr Raum schaffen möchtest. Wähle daraus ein Anliegen.',
      'Welche Gewohnheit könnte dich über das Jahr dabei unterstützen?',
      'Rückblick zum Jahreszeitenwechsel','Notiere, was dich seit dem letzten Rückblick getragen hat. Passe dein Anliegen an die aktuelle Lebenssituation an.',
      'Was möchtest du bewahren, verändern oder loslassen?',false),
    ('workbook','Digitales Reflexions-Arbeitsbuch','Zwei private Übungen mit Platz für persönliche Antworten.',
      'Nimm dir so viel Zeit, wie für dich stimmig ist. Deine persönlichen Antworten werden in deinem eigenen Konto gespeichert.',
      'Meine Standortbestimmung','Was gerade wichtig ist','Denke an die letzte Woche. Wähle eine Situation, in der du gemerkt hast, was dir guttut.',
      'Was war in dieser Situation anders? Schreibe auf, was du daraus mitnimmst.',
      'Mein nächster Schritt','Wähle eine kleine Veränderung, die du in den nächsten Tagen ausprobieren möchtest.',
      'Welche Unterstützung brauchst du dafür und woran erkennst du, dass der Schritt gelungen ist?',true)
),
days(day,title,instruction,reflection) as (
  values
    (1,'Ankommen','Setz dich kurz hin und spüre deine Füsse am Boden.','Was nimmst du gerade wahr?'),
    (2,'Den Morgen bewusst beginnen','Nimm dir vor der ersten Aufgabe drei ruhige Atemzüge Zeit.','Was verändert sich für dich, wenn du langsamer beginnst?'),
    (3,'Ein Geräusch entdecken','Höre eine Minute lang auf die Geräusche in deiner Umgebung.','Welches Geräusch ist dir besonders aufgefallen?'),
    (4,'Eine Pause einplanen','Setze dir eine kurze Pause zwischen zwei Aufgaben und lass den Blick schweifen.','Was hat die Pause für dich möglich gemacht?'),
    (5,'Eine Farbe finden','Such dir unterwegs eine Farbe aus und achte darauf, wo sie erscheint.','Was hast du neu entdeckt?'),
    (6,'Für etwas dankbar sein','Erinnere dich an eine kleine Geste oder einen Moment, der dir gutgetan hat.','Was möchtest du davon bewusst in Erinnerung behalten?'),
    (7,'Die erste Woche anschauen','Lies deine bisherigen Notizen und markiere einen Moment, an den du dich gern erinnerst.','Welche Übung möchtest du beibehalten?'),
    (8,'Bedürfnisse wahrnehmen','Unterbrich kurz, bevor du eine neue Aufgabe beginnst. Benenne, was du gerade brauchst.','Woran hast du dein Bedürfnis erkannt?'),
    (9,'Eine klare Bitte formulieren','Wähle ein Anliegen und formuliere eine kleine, konkrete Bitte.','Wie fühlt sich die Bitte an, wenn du sie aussprechen würdest?'),
    (10,'Langsamer gehen','Geh einen kurzen Abschnitt zu Fuss und nimm den Bodenkontakt bei jedem Schritt wahr.','Was fällt dir auf, wenn du das Tempo änderst?'),
    (11,'Gedanken vorbeiziehen lassen','Bemerke einen wiederkehrenden Gedanken und kehre danach zu einer konkreten Sinneswahrnehmung zurück.','Wie hat sich die Aufmerksamkeit dabei bewegt?'),
    (12,'Eine persönliche Grenze spüren','Erinnere dich an eine Situation, in der du eine Pause oder Abstand gebraucht hast.','Was hätte dir geholfen, deine Grenze rechtzeitig zu erkennen?'),
    (13,'Bewusst zuhören','Höre in einem kurzen Gespräch zu und fasse danach zusammen, was du verstanden hast.','Was hast du durch das Zuhören besser verstanden?'),
    (14,'Zwei Wochen rückblicken','Wähle zwei Übungen aus, die du ohne viel Aufwand in den Alltag aufnehmen kannst.','Wann möchtest du beide in der kommenden Woche nutzen?'),
    (15,'Eine Stärke benennen','Erinnere dich an einen Moment, in dem dir eine Aufgabe gut gelungen ist.','Welche Fähigkeit hat dir in dieser Situation geholfen?'),
    (16,'Einen hilfreichen Satz finden','Schreibe einen freundlichen Satz auf, den du in einem schwierigen Moment zu dir sagen könntest.','Warum passt dieser Satz zu dir?'),
    (17,'Eine Erwartung überprüfen','Nimm eine Erwartung an deinen Tag wahr. Frage dich, welche Veränderung möglich wäre.','Welche Erwartung könntest du heute etwas lockern?'),
    (18,'Mit fünf Sinnen beobachten','Wähle einen vertrauten Gegenstand und beschreibe, was du beim Betrachten oder Berühren wahrnimmst.','Welches Detail war für dich neu?'),
    (19,'Kraft in der Natur finden','Verbringe bei passenden Bedingungen ein paar Minuten draussen oder schau aus dem Fenster ins Freie.','Welches natürliche Element hat deine Aufmerksamkeit geweckt?'),
    (20,'Mit dir selbst geduldig sein','Wähle eine Aufgabe, die du in einem ruhigen Tempo erledigst.','Wann kam der Impuls, schneller zu sein, und wie bist du damit umgegangen?'),
    (21,'Drei Wochen rückblicken','Vergleiche eine frühe Notiz mit einer aktuellen. Achte auf eine Veränderung, die dir bedeutsam ist.','Was möchtest du dir für die nächste Woche gönnen?'),
    (22,'Etwas vereinfachen','Wähle eine wiederkehrende Aufgabe und überlege, welchen kleinen Schritt du vereinfachen kannst.','Was würde dadurch leichter für dich?'),
    (23,'Verbindung wahrnehmen','Erinnere dich an einen Kontakt, bei dem du dich verstanden gefühlt hast.','Was hat dir in diesem Moment Verbundenheit vermittelt?'),
    (24,'Eine Minute still sein','Nimm dir eine Minute ohne zusätzliche Aufgabe. Lass den Blick auf einem ruhigen Punkt verweilen.','Was ist dir in dieser Minute aufgefallen?'),
    (25,'Den Abend abschliessen','Schreibe vor dem Ende des Tages einen Moment auf, den du bewusst wahrgenommen hast.','Warum möchtest du dich an diesen Moment erinnern?'),
    (26,'Eigene Prioritäten setzen','Wähle eine Aufgabe, die dir persönlich wichtig ist, und gib ihr einen realistischen Zeitrahmen.','Was macht diese Priorität für dich stimmig?'),
    (27,'Eine Übung wiederholen','Wähle deine liebste Übung aus den vergangenen Tagen und wiederhole sie in Ruhe.','Wie unterscheidet sich deine heutige Wahrnehmung von der ersten?'),
    (28,'Die vierte Woche anschauen','Sortiere deine Notizen und wähle einen Gedanken, der dich auch künftig begleiten soll.','Wo kannst du diesen Gedanken im Alltag sichtbar machen?'),
    (29,'Einen eigenen Rhythmus finden','Plane zwei kurze Momente der Achtsamkeit für die kommende Woche.','Welche Tageszeiten passen wirklich zu deinem Alltag?'),
    (30,'Den Weg weiterführen','Schreibe einen kurzen Rückblick auf deine Zeit mit den Übungen. Wähle eine Praxis, die du weiterführen möchtest.','Woran möchtest du dich erinnern, wenn du in vier Wochen zurückblickst?')
),
programs(length) as (values(7),(14),(21),(30)),
templates as (
  select f.key,f.title,f.summary,f.body,f.workbook,jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'title',f.chapter,'lessons',jsonb_build_array(
      jsonb_build_object('id',gen_random_uuid(),'title',f.first_title,'text',f.first_text,'exercise',f.first_exercise,'minutes',8),
      jsonb_build_object('id',gen_random_uuid(),'title',f.last_title,'text',f.last_text,'exercise',f.last_exercise,'minutes',8)
    )
  )) as curriculum
  from formats f
  union all
  select 'days-'||p.length,p.length||' Tage Achtsamkeit','Tägliche Beobachtung und kurze Wochenrückblicke.',
    'Nimm dir jeden Tag ein paar Minuten. Wähle einen Zeitpunkt, der zu deinem Alltag passt, und notiere, was du in der Übung beobachtest.',
    false,(
      select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'title','Woche '||w.week,'lessons',w.lessons) order by w.week)
      from (
        select (d.day-1)/7+1 as week,
          jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'title','Tag '||d.day||' · '||d.title,
            'text',d.instruction,'exercise',d.reflection,'minutes',7) order by d.day) as lessons
        from days d where d.day<=p.length group by (d.day-1)/7+1
      ) w
    )
  from programs p
)
insert into public.runa_course_drafts (slug,title,summary,body,is_workbook,curriculum,is_template)
select md5('runa-learning-template-v1/'||key)::uuid::text,title,summary,body,workbook,curriculum,true
from templates
on conflict (slug) do nothing;
