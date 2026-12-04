-- Redaktionelle Erstfassung. Die Kurse werden ausschliesslich als private Entwürfe angelegt.
with modules(number,title) as (
  values
    (1,'Ankommen bei dir'),(2,'Deine Bedürfnisse erkennen'),(3,'Alte Muster loslassen'),
    (4,'Deine innere Stärke entdecken'),(5,'Die Natur als Kraftquelle'),(6,'Dein neuer Weg')
),
lessons(module,number,title,minutes,body,exercise) as (
  values
    (1,1,'Dein Ausgangspunkt',15,
      $content$Selbstverbundenheit beginnt mit einer einfachen Frage. Was ist gerade für mich stimmig? Eine Antwort kann sich je nach Tag ändern. In diesem Kurs beobachtest du dich in konkreten Situationen, erprobtest kleine Veränderungen und wählst daraus, was dir im Alltag hilft.

Schau auf die letzten sieben Tage. Erinnere dich an einen Moment, in dem du dich ruhig oder ganz bei dir gefühlt hast, und an einen Moment, in dem du an dir vorbeigegangen bist. Schreibe zunächst die beobachtbaren Ereignisse auf. Welche Menschen waren dabei? Was hast du getan? Notiere erst danach, was du gedacht oder gefühlt hast. Diese Reihenfolge hilft, eine Beobachtung von einer Vermutung zu unterscheiden.

Wenn eine Aufgabe im Moment unpassend ist, darfst du sie auslassen und einen früheren Impuls wiederholen. Deine Einträge gehören dir. Für die kommenden Module genügt ein kurzer, realistischer Zeitrahmen, beispielsweise zweimal pro Woche fünfzehn Minuten.$content$,
      'Notiere für beide Situationen Ort, Handlung und Gefühl. Wähle ein Wort dafür, wie du dich aktuell erlebst. Ergänze einen Satz dazu, was du dir von diesen sechs Modulen wünschst.'),
    (1,2,'Meditationstext zur Aufnahme – Ankommen bei dir',8,
      $content$Setz dich bequem hin oder bleib so stehen, wie es dir gerade guttut. Du kannst den Blick weich werden lassen oder die Augen offen halten. Nimm wahr, wie der Boden dich trägt. Lass deine Hände an einem Ort ruhen, der sich angenehm anfühlt. [8 Sekunden Stille]

Höre auf ein Geräusch in deiner Nähe. Vielleicht gibt es weitere Geräusche im Hintergrund. Du kannst sie einfach da sein lassen. Spüre danach den Kontakt deiner Füsse zum Boden. Hat sich dein Gewicht verändert? [12 Sekunden Stille]

Wenn es sich für dich stimmig anfühlt, nimm nun einen Atemzug wahr. Beobachte, wo du die Bewegung bemerkst. Dein Atem darf seinen eigenen Rhythmus behalten. Wenn deine Gedanken abschweifen, komm zu den Füssen oder zu einem Geräusch zurück. [15 Sekunden Stille]

Frage dich leise: Was brauche ich für diesen Moment? Vielleicht taucht ein Wort auf. Vielleicht möchtest du die Frage noch offenlassen. Gib dir dafür etwas Zeit. [15 Sekunden Stille]

Spüre zum Abschluss den Kontakt mit deiner Sitzfläche oder mit dem Boden. Beweg deine Finger und lass den Blick in deiner Umgebung ankommen. Wähle einen kleinen Schritt, der jetzt gut zu dir passt.$content$,
      'Nach dem Lesen oder Anhören notiere ein Wort für deine aktuelle Stimmung. Wähle einen Moment im Alltag, in dem du den Kontakt deiner Füsse zum Boden erneut wahrnehmen möchtest.'),
    (2,1,'Das Bedürfnis hinter dem Wunsch',15,
      $content$Ein Wunsch beschreibt häufig eine bestimmte Lösung. Ein Bedürfnis benennt, was dir daran wichtig ist. Wenn du dir etwa einen freien Abend wünschst, geht es vielleicht um Ruhe, Selbstbestimmung oder Zeit mit einem Menschen, der dir nahesteht. Dasselbe Bedürfnis lässt sich auf verschiedenen Wegen berücksichtigen.

Beginne mit einer konkreten Alltagssituation. Denk daran, welche Reaktion dir spontan einfällt. Formuliere anschliessend zwei Möglichkeiten für das Bedürfnis, das hinter deiner Reaktion stehen könnte. Prüfe, welche Erklärung zu deinen Beobachtungen passt. Du musst dich nicht sofort entscheiden.

Formuliere dann eine Bitte, die zeitlich und praktisch verständlich ist. «Können wir morgen bis fünfzehn Uhr abmachen, wer den Einkauf übernimmt?» gibt der anderen Person eine konkrete Möglichkeit zu reagieren.$content$,
      'Schreibe vier Zeilen: Situation, Gefühl, mögliches Bedürfnis und konkrete Bitte. Notiere eine zweite, selbst umsetzbare Möglichkeit, dem Bedürfnis Raum zu geben.'),
    (2,2,'Eine Grenze ausprobieren',15,
      $content$Eine Grenze beschreibt, was du in einer konkreten Situation mittragen kannst. Wähle für diese Übung eine Alltagssituation, in der Veränderungen in kleinen Schritten möglich sind. Beobachte, ob du zum Beispiel müde wirst, innerlich unruhig bist oder Zeit zum Nachdenken brauchst.

Übe einen Satz, der deine Entscheidung klar ausdrückt. «Heute kann ich das nicht übernehmen. Morgen kann ich dir zwanzig Minuten helfen.» Du kannst auch um Bedenkzeit bitten. «Ich prüfe zuerst meinen Kalender und melde mich.» Wähle eine Formulierung, die du im eigenen Ton sagen würdest.

Beobachte, wie sich der Satz beim Aussprechen anfühlt. Passe ihn an, bis er klar und respektvoll klingt. Entscheide selbst, wann du ihn im Alltag ausprobieren möchtest.$content$,
      'Beschreibe ein frühes Signal, eine passende Grenze und deinen konkreten Satz. Prüfe nach der Situation, was sich an deiner Reaktion oder am Gespräch verändert hat.'),
    (3,1,'Das Muster im Alltag erkennen',15,
      $content$Wiederkehrende Gewohnheiten haben oft einen praktischen Nutzen. Vielleicht sagst du sofort Ja, um eine Entscheidung schnell abzuschliessen. Beginne mit der Frage, wozu die Gewohnheit in der konkreten Situation beiträgt. Anschliessend kannst du prüfen, ob der Preis dafür für dich tragbar ist.

Halte drei Punkte fest. Was ist unmittelbar vorher passiert? Was hast du dann getan? Was ist direkt danach leichter oder schwieriger geworden? Verwende beobachtbare Angaben. «Ich versprach am Telefon sofort, den Termin zu übernehmen» ist genauer als «Ich kann nie Grenzen setzen».

Wähle im Verlauf der nächsten Tage einen Moment, in dem sich ein ähnlicher Auslöser zeigt. Du darfst ihn erst beobachten, bevor du eine andere Reaktion ausprobierst.$content$,
      'Erstelle ein kurzes Musterprotokoll mit Auslöser, Reaktion, unmittelbarem Vorteil und längerfristiger Folge. Benenne eine Sache, die du an deiner bisherigen Reaktion schätzt.'),
    (3,2,'Eine Alternative entwerfen',15,
      $content$Entscheide dich für eine kleine Alternative, die du im richtigen Moment abrufen kannst. Bei einer spontanen Anfrage kann ein kurzer Standardsatz helfen. Wenn jemand etwas von mir möchte, sage ich zuerst: «Ich gebe dir später Bescheid.»

Übe die Alternative in Gedanken mit einer gewöhnlichen Alltagssituation. Stelle dir den Auslöser vor. Sag den Satz einmal laut oder notiere ihn auf einer Karte. Lege fest, woran du beim nächsten Mal den passenden Augenblick erkennst.

Wenn du nach einem Versuch wieder auf die vertraute Art reagierst, schreib auf, welcher Teil des Plans in der Situation praktikabel war. Passe den Schritt an, bis er klein genug für deinen Alltag ist.$content$,
      'Formuliere deinen Wenn-dann-Satz. Führe ihn innerhalb der nächsten Woche einmal aus. Notiere danach, was geholfen hat und was du für einen weiteren Versuch vereinfachen möchtest.'),
    (4,1,'Eine persönliche Ressourcenkarte',15,
      $content$Stärke zeigt sich auch in gewöhnlichen Situationen. Vielleicht hast du eine Bitte ausgesprochen, um Hilfe gebeten oder dir eine Pause erlaubt. Sammle Beispiele, die du tatsächlich erlebt hast.

Zeichne vier Felder: eigene Fähigkeiten, unterstützende Menschen, Orte zum Auftanken und hilfreiche Gewohnheiten. Notiere zu jedem Feld mindestens ein konkretes Beispiel. Ein Name oder Ort genügt, wenn du weisst, weshalb er für dich hilfreich ist.

Wähle am Ende für eine aktuelle Herausforderung eine Kombination aus zwei Feldern. Vielleicht planst du eine ruhige Runde im Freien und sprichst danach mit einer vertrauten Person.$content$,
      'Fülle die vier Felder aus. Wähle zwei Ressourcen für eine konkrete Situation der nächsten Woche und trage einen passenden Zeitpunkt ein.'),
    (4,2,'Eine glaubwürdige Affirmation wählen',10,
      $content$Ein hilfreicher Satz soll zu deiner eigenen Stimme passen. Wenn sich «Ich bin immer mutig» zu weit weg anfühlt, kannst du konkreter werden. «Ich kann mir Zeit nehmen, bevor ich antworte» beschreibt eine Möglichkeit, die du ausprobieren kannst.

Wähle aus deiner Ressourcenkarte ein Beispiel, bei dem du etwas Hilfreiches getan hast. Formuliere daraus einen Satz für eine ähnliche Situation. Lies ihn einmal laut und ersetze Wörter, die du selbst im Alltag nicht verwenden würdest.

Halte den Satz an einem Ort fest, an dem er dich im richtigen Moment erreicht. Verbinde ihn mit einer kleinen Handlung, etwa einem Moment der Bedenkzeit.$content$,
      'Schreibe einen glaubwürdigen, freundlichen Satz auf. Ergänze den konkreten Moment und die Handlung, die er begleiten soll.'),
    (5,1,'Naturbeobachtung und Naturtagebuch',20,
      $content$Wähle einen zugänglichen und sicheren Ort im Freien oder einen Platz am Fenster. Stell einen kurzen Zeitrahmen ein. Suche einen natürlichen Gegenstand, etwa eine Pflanze, einen Stein oder einen Ast. Nimm nacheinander Form, Farbe und Veränderung wahr.

Schreibe zuerst auf, was du beobachtest. Ein Blatt bewegt sich im Wind. Ein Geräusch kommt näher. Ergänze danach, was dieser Moment in dir auslöst. Beides darf nebeneinander bestehen und sich bei einer späteren Beobachtung verändern.

Greife dieselbe Übung an einem anderen Tag wieder auf. Achte darauf, was am Ort anders ist und wie du selbst an diesem Tag wahrnimmst.$content$,
      'Notiere Datum, Ort und drei Beobachtungen. Ergänze ein Gefühl und einen Satz, was du beim nächsten Naturmoment genauer betrachten willst.'),
    (5,2,'Meditationstext zur Aufnahme – Bei einem Naturmoment bleiben',8,
      $content$Wähle einen sicheren Platz und einen Gegenstand aus der Natur, den du von dort sehen kannst. Bleib so, wie es sich für dich bequem anfühlt. Lass deinen Blick bei diesem Gegenstand ankommen. [8 Sekunden Stille]

Bemerke seine Umrisse. Vielleicht fällt dir die Richtung einer Linie auf. Schau danach, wo es heller und wo es dunkler ist. Lass dir Zeit, ein einziges Detail wahrzunehmen. [12 Sekunden Stille]

Weite den Blick etwas und bemerke, was den Gegenstand umgibt. Spüre gleichzeitig, wie deine Füsse den Boden berühren. Wenn du magst, nimm einen Atemzug in seinem eigenen Rhythmus wahr. [12 Sekunden Stille]

Lass den Blick nochmals zu dem Detail zurückkehren, das du zu Beginn bemerkt hast. Vielleicht ist es jetzt anders zu sehen. Verweile kurz bei dieser Wahrnehmung. [15 Sekunden Stille]

Spüre zum Abschluss, wie du hier sitzt oder stehst. Bewegung in deinem Tempo bringt dich zurück in den nächsten Moment. Nimm eine Beobachtung mit, an die du dich im Verlauf des Tages erinnern möchtest.$content$,
      'Schreibe eine Beobachtung aus dieser Übung in dein Naturtagebuch. Wähle einen Zeitpunkt, an dem du einen ähnlichen Moment im Alltag wiederholen kannst.'),
    (6,1,'Dein persönlicher Entwicklungsplan',20,
      $content$Lies deine erste Standortbestimmung und einige Notizen aus den Modulen. Wähle eine Einsicht, die du im Alltag weiterverfolgen möchtest. Formuliere dafür ein Ziel, das du selbst beeinflussen kannst. «Ich nehme mir mittwochs nach der Arbeit zehn Minuten für einen Spaziergang» ist konkret und lässt Raum für Anpassungen.

Plane vier Wochen. Wähle für die erste Woche eine kleine Handlung. Bestimme, welche Ressourcen du hinzuziehen kannst. Entscheide für Woche zwei und drei, ob du die Handlung beibehalten oder vereinfachen möchtest. Plane am Ende von Woche vier ein kurzes Gespräch mit dir selbst, schriftlich oder als Gedankenrunde.

Wenn eine Woche anders verläuft als erwartet, passe den Plan an deine Situation an. Ein neuer Zeitpunkt oder ein kleinerer Schritt kann die Praxis tragfähig machen.$content$,
      'Halte Ziel, ersten Schritt, Zeitpunkt, Unterstützung und Rückblickdatum fest. Schreibe auch auf, woran du erkennen wirst, dass eine Anpassung sinnvoll ist.'),
    (6,2,'Abschlussreflexion und Ausblick',15,
      $content$Vergleiche die erste und die letzte Notiz zum Kurs. Welche Beobachtungen bleiben dir besonders? Es kann eine Veränderung im Verhalten sein oder ein Bedürfnis, das du zum ersten Mal klar benannt hast.

Entscheide, welche zwei Übungen du weiterführen möchtest. Wähle einen konkreten Anlass für jede Übung und lege fest, wann du deinen Entwicklungsplan erneut anschaust. Wenn du magst, notiere eine Frage, die du später in einem Coaching oder Gespräch vertiefen möchtest.

Notiere das Datum deines persönlichen Abschlusses im Arbeitsbuch. Wenn du später auf deine Entwicklung zurückblickst, helfen dir dieses Datum und deine eigenen Beobachtungen dabei, dich an den Ausgangspunkt zu erinnern.$content$,
      'Vervollständige drei Sätze: Das habe ich erkannt. Das nehme ich in meinen Alltag mit. Dabei wünsche ich mir Unterstützung. Wähle danach einen Tag für deinen Vier-Wochen-Rückblick.')
)
insert into public.runa_course_drafts(slug,title,summary,body,curriculum,is_workbook)
values (
  md5('runa-learning-self-connection-v1/course')::uuid::text,
  'Zurück zu dir – Deine Reise zu mehr Selbstverbundenheit',
  'Sechs Module für Selbstreflexion, Zeit in der Natur und kleine Schritte im Alltag.',
  'Dieser Selbstlernkurs begleitet dich von einer persönlichen Standortbestimmung zu einem konkreten Vier-Wochen-Plan. Arbeite in deinem Tempo und nutze das begleitende Arbeitsbuch für deine privaten Notizen.',
  (select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'title',m.title,'lessons',(
    select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'title',l.title,'minutes',l.minutes,
      'text',l.body,'exercise',l.exercise) ||
      case when (l.module,l.number)=(2,1) then jsonb_build_object('blocks',jsonb_build_array(
        jsonb_build_object('id',gen_random_uuid(),'kind','checklist','text',
          concat_ws(chr(10),'Die konkrete Situation beschreiben','Ein Gefühl benennen','Ein Bedürfnis prüfen','Eine umsetzbare Bitte formulieren'))
      )) else '{}'::jsonb end order by l.number) from lessons l where l.module=m.number
  )) order by m.number) from modules m),
  false
)
on conflict(slug) do nothing;
