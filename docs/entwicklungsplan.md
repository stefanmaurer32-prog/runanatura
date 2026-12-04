# Runa Natura Entwicklungsplan

## Audiothek

- Fabienne verwaltet eigene MP3-, WAV- und M4A-Aufnahmen als Entwürfe und kann vor der Freigabe anhören. Erfasst werden Titel, Beschreibung, Stimme, Titelbild, Kategorie und automatisch erkannte Dauer.
- Aufnahmen lassen sich zum gewünschten Zeitpunkt freigeben, ausblenden und austauschen. Die Dateien liegen in einem privaten Supabase-Storage-Bucket. Mitglieder erhalten den Stream über die Website.
- Kostenlose Aufnahmen sind für Mitglieder abspielbar. Bei kostenpflichtigen Titeln zeigt die Audiothek den Preis. Die Administration kann den Zugriff einem Mitglied zuordnen. Eine automatische Zahlungsabwicklung ist als separater Schritt vorgesehen.
- Die Mitglieder können suchen, nach Kategorien filtern, Favoriten und persönliche Playlists speichern. Der Player für eigene Aufnahmen bietet Tempo, Einschlaftimer und Weiterhören.
- Insight Timer wird über offizielle Widgets und Direktlinks eingebunden. Externe Einträge bleiben kostenlos. KI-Audio ist eine mögliche spätere Quelle.

- Fabienne kann eine Meditation direkt im Browser aufnehmen, pausieren, anhören und als Entwurf speichern. Sie kann die Aufnahme vor dem Speichern herunterladen.

- Fabienne kann bestehende Aufnahmen im Browser bearbeiten, den Pegel angleichen und bei Sprache tiefe Störgeräusche reduzieren. Eine eigene oder lizenzierte Musikdatei lässt sich leise untermischen. Die bearbeitete Vorschau kann sie als MP3 herunterladen oder als neuen Entwurf speichern.

- Meditationstexte lassen sich mit thematischen Vorlagen, Zieldauer und Pausenmarken als private Entwürfe vorbereiten. Die Sprechansicht enthält den gespeicherten Text und die Mikrofonaufnahme, die den Titel des Entwurfs übernimmt.

- Die Meditationsbibliothek bündelt alle Einträge und die Ansichten für veröffentlichte, geplante, archivierte und gelöschte Meditationen sowie Entwürfe. Die Suche lässt sich mit Kategorie, Status, Zugangsart und Erstellungsdatum kombinieren.
- Fabienne kann Titelbilder entfernen und Meditationen inklusive ihrer Medien als unabhängige Entwürfe duplizieren. Der Papierkorb lässt sich wiederherstellen. Bei Archivierung, Papierkorb und Wiederherstellung wird eine geplante oder laufende Freigabe aufgehoben.

### Spätere Ausbaustufen
- Freie KI-gestützte Textentwürfe mit redaktioneller Prüfung
- Personalisierte Empfehlungen und aggregierte Hörstatistik
- Optionale Benachrichtigungen über neue Meditationen

## Runa Lernwelt – Raum für dein persönliches Wachstum

- Die Administration erstellt Kurse mit geordneten Kapiteln und Lektionen. Eine Lektion kann Lerninhalt, Lernzeit und Praxisübung enthalten.
- Der Kursentwurf wird vor der Freigabe geprüft. Mitglieder erhalten die freigegebene Fassung, ihren persönlichen Lernfortschritt und eine Möglichkeit, Kursinhalte und Übungen als Textdatei herunterzuladen.
- Bereits freigegebene Einzelmaterialien können weiter verwendet und bei Bedarf in einen Kurs umgebaut werden.

- In der Mitgliederübersicht der Runa Lernwelt sind Kurse und Einzelmaterial getrennt zugänglich. Der Lernfortschritt zeigt abgeschlossene Lektionen und führt direkt zur nächsten offenen Lektion.
- Auf den bestehenden Kursentwürfen, Freigaben und Lernfortschritten aufbauen. Die Lernwelt soll eigenständig erstellte Online-Kurse, Coaching-Programme, digitale Arbeitsbücher und Lernmaterialien bündeln.
- Kurse und einzelne Lernmaterialien können kostenlos, zum Einzelpreis, im Paket oder über beide Zugangswege angeboten werden. Freischaltungen steuern Lektionen, Lernfortschritt und Textdownloads. Für Mitglieder ohne Zugang zeigt die Lernwelt die Beschreibung und die verfügbaren Angebote.

## Registrierung, Mitgliedschaften und Verkauf

- Angemeldete Mitglieder können unter «Mein Konto» ihre Profil- und Kontaktangaben ändern und die Einlösung eines Einladungscodes aufrufen.

- Die kostenlose Registrierung ohne Einladung und das Zurücksetzen des Passworts sind vorbereitet. Bei der Anmeldung werden Vor- und Nachname, E-Mail und die bestätigten Dokumentversionen von AGB und Datenschutzerklärung erfasst. Sobald die E-Mail-Adresse bestätigt ist, erhält das Konto die vorhandene Rolle für kostenlose Mitgliederinhalte. Eine separate Willkommens-E-Mail ist noch vorgesehen.
- Der Start auf Render setzt freigegebene AGB- und Datenschutzfassungen, bestätigungspflichtige E-Mail-Anmeldung und einen verifizierten Versand für Bestätigung und Passwort-Reset in Supabase voraus. Für die Freischaltung `RUNA_PUBLIC_REGISTRATION_ENABLED=true`, `RUNA_AUTH_SITE_URL` und die dazugehörige Supabase-Weiterleitung `/mitglieder/auth/bestaetigen` konfigurieren. Die E-Mail-Vorlagen müssen die Bestätigungs- und Reset-Links über die Supabase-Bestätigungsadresse zustellen. Versand und E-Mail-Weiterleitung mit einem freigegebenen Testkonto prüfen.
- Einladungscodes optional halten und ihre nachträgliche Einlösung im Konto ermöglichen. Mitglieder sollen persönliche Kontodaten verwalten und eine Kontolöschung veranlassen können.
- In der Administration lassen sich Mitgliedschaftspakete mit Beschreibung, CHF-Preis und Anzeige für einmalige, monatliche oder jährliche Abrechnung erstellen. Pakete können ausgewählte eigene Meditationen enthalten. Fabienne kann Pakete manuell und bei Bedarf befristet freischalten oder entziehen.
- Einzelpreis und Zugang über ein Paket können beim selben Titel kombiniert werden. Titel können auch ausschliesslich in einem Paket angeboten werden. Bereits bestehende Einzelfreischaltungen bleiben gültig. Das Ausblenden eines Pakets verhindert neue Freischaltungen und lässt bestehende Zuweisungen bis zum Ablauf oder Entzug wirksam.
- Fabienne kann Kurse gemeinsam mit Meditationen in ein Mitgliedschaftspaket aufnehmen. Einzelfreischaltungen für Kurse lassen sich unabhängig vom Paket vergeben und entziehen. Mitglieder können verfügbare Kurse, Meditationen und Pakete unverbindlich anfragen. Die Administration erfasst einen bestätigten Zahlungseingang und schaltet den Zugang im selben Schritt frei. Die Anfrage bewahrt den angezeigten Preis. Automatische Online-Zahlungen folgen separat.

## Persönlicher Naturzykluskompass

- Perspektivisch als installierbare Web-App unter `/naturzykluskompass` mit gemeinsamem Runa-Natura-Konto planen. Mobil nutzbar, mit dem unveränderten Runa-Natura-Logo und eigenständiger Navigation für Heute, Zyklus, Mondkompass, Kalender, Seelentagebuch, Schatzkiste und Profil.
- Die erste Version verbindet ein persönliches Zyklusrad mit den inneren Jahreszeiten, astronomischen Mondphasen, tropischen Mondzeichen und Wechselzeiten. Mond- und saisonale Begleitung können auch unabhängig vom Zyklus genutzt werden. Zyklusphasen sind Schätzungen zur persönlichen Orientierung.
- Redaktionelle Beschreibungen, Impulse, Reflexionsfragen und Bilder sollen im CMS bearbeitbar sein. Eine regelbasierte Tagesübersicht kann diese Inhalte nach den gewählten Themen, Zyklus, Mond und Jahreszeit zusammenstellen. Beobachtungen, astronomische Daten und symbolische Deutungen bleiben als solche erkennbar.
- Journal mit freien Einträgen und freiwilligen Fragen, Dankbarkeitsjournal, Stimmung und Verlauf als persönliche Funktionen vorsehen. Kalender, Erinnerungen, Favoriten und Schatzkiste später ergänzen.
- Zyklus- und Tagebuchdaten getrennt von Community, Shop und redaktionellen Inhalten halten. Nur der Person selbst Zugriff auf ihre Einträge geben. Eigene Exporte und Löschungen von Anfang an vorsehen. Persönliche Inhalte aus öffentlichen Caches und Push-Nachrichten heraushalten.
- Next.js unterstützt das Web-App-Manifest. Für Mondphase und Mondposition kommt die JavaScript-Bibliothek [Astronomy Engine](https://github.com/cosinekitty/astronomy) infrage. Berechnete Zeichenwechsel vor der Umsetzung anhand von Referenzdaten und Zeitzonenwechseln prüfen. [JPL Horizons](https://ssd.jpl.nasa.gov/planets/orbits.html) ist als Referenz für die astronomischen Positionen geeignet. UTC-Zeitpunkte getrennt von der lokalen Anzeige halten.

- Für den Einstieg die bestehende Website und das gemeinsame Konto nutzen. Der geschützte Teil erhält eigene Berechtigungen und einen getrennten Datenbestand. Die Offline-Funktion zunächst auf öffentliche Oberflächenelemente beschränken. Synchronisierung, Aufbewahrung, Löschung aus Sicherungskopien und Betriebskosten vor einer Freigabe mit echten Gesundheitsdaten festlegen.
- Für einen technischen Prototyp die astronomischen Berechnungen lokal ausführen und redaktionelle Impulse regelbasiert zuordnen. Hosting, Datenbank, Sicherungen, E-Mail und Wartung sind die wesentlichen laufenden Kostenpositionen. Eine Aufwandsschätzung für die erste Version braucht einen definierten Umfang für Journal, Kalender, redaktionelle Verwaltung, Export und Löschung.
