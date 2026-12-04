# Runa Natura Entwicklungsplan

## Coaching & Workshops

- Fabienne kann Angebotskategorien direkt in der Angebotsübersicht anlegen und bearbeiten. Die Bezeichnung, interne Beschreibung, das Symbol, die Reihenfolge und die Sichtbarkeit sind einstellbar. Bestehende Zuordnungen und Kategorieverweise bleiben beim Umbenennen erhalten. Neue aktive Kategorien stehen im Angebotseditor zur Auswahl.

## E-Mail-Verwaltung & Automatisierungen

- Ein zentraler Adminbereich verwaltet Vorlagen für Kurse, Workshops, Coaching, Shop und Mitgliedschaften. Vorbereitete Texte sind Entwürfe. Fabienne kann sie bearbeiten, duplizieren, freigeben, aus dem Papierkorb oder aus dem Versionsverlauf wiederherstellen und mit Beispieldaten für Desktop und Smartphone prüfen.
- Fabienne verwaltet E-Mail-Platzhalter zentral. Feste Texte und Links, verfügbare Datenfelder, Vorlagenbereiche, Vorschauwerte und das Verhalten bei fehlenden Werten lassen sich konfigurieren. Frühere Kürzel bleiben gültig. Die Verwaltung zeigt die betroffenen Vorlagen und Regeln. Persönliche Links beziehen ihren Wert aus ihrem geschützten Ablauf.
- Nach bestätigter Teilnahme kann Fabienne eine freiwillige, ehrliche Google-Bewertung erbitten. Ein konfigurierbares Dankeschön erhält die gesamte bestätigte Teilnehmergruppe unabhängig von einer Bewertung. Beide Nachrichten haben eigene Vorlagen. Die Anlage eines Bewertungslinks oder einer Freigabe allein löst keinen Versand aus.
- Versandregeln lassen sich als Entwürfe pro Angebot oder angebotsübergreifend mit Auslöser, Bedingung, Vorlage und relativem Zeitpunkt vorbereiten. Mehrere Erinnerungen können parallel geplant und anhand eines Beispiels in Schweizer Zeit geprüft werden.
- Im Buchungskalender zeigt die E-Mail-Vorschau pro Buchung passende Regeln für Kursbeginn, Kursende und Nachrückfrist. Sie verwendet Buchungsdaten und den aktuellen Termin, zeigt den berechneten Zeitpunkt und hält fehlende Angaben, Stornierungen und ausstehende Teilnahmebestätigungen fest. Die Vorschau speichert keine Nachrichten.
- In der Bestellverwaltung zeigt die E-Mail-Vorschau Regeln für Bestelleingang, bestätigte Zahlung und geschlossene Bestellanfragen. Sie verwendet die vorhandene Bestell-ID als Referenz und setzt nur das zum jeweiligen Status passende Ereignis an. Unbekannte persönliche Zahlungs- und Downloadlinks werden als fehlend angezeigt.
- In der Mitgliedschaftsverwaltung zeigt die E-Mail-Vorschau die Kontobestätigung sowie Beginn, Ablauf und Entzug eines zugewiesenen Pakets anhand gespeicherter Zeitpunkte. Pakete ohne Ablaufdatum lösen in der Vorschau keine Erinnerung aus. Eine Verlängerung hat derzeit keinen eigenen Ereigniszeitpunkt. Bestätigungs- und Passwort-Links bleiben beim Authentifizierungsdienst.
- Aus den Buchungs-, Bestell-, Konto- und Mitgliedschaftsvorschauen lässt sich pro Regel ein Eintrag in der E-Mail-Testwarteschlange speichern. «Neu prüfen» berechnet den Zeitpunkt erneut und setzt nicht mehr zutreffende Einträge aus. Gespeichert werden Referenzen, Zeitpunkt und Prüfergebnis. Die Testwarteschlange hat keinen Versandanschluss.
- Die Sammelprüfung berechnet alle passenden Regeln einer Buchung in einem Schritt und zeigt die Einträge nach Versandzeitpunkt. Frühere Einträge zu entfernten Regeln oder nicht verfügbaren Buchungen bleiben mit einem ausgesetzten Status sichtbar.
- Für eine spätere Versandwarteschlange die automatische Neuberechnung bei Terminänderungen und das Verwerfen bei Stornierungen integrieren.
- Wartelisten je Kurs konfigurieren. Freie Plätze nach der gewählten Reihenfolge reservieren, zeitlich begrenzte Bestätigungs- und Absagelinks bereitstellen und nach Ablauf einmalig an die nächste berechtigte Person weitergeben. Kapazität und Platzvergabe atomar prüfen. Manuelle Platzvergabe unterstützen.
- Durchführungsbedingungen, Vorwarnung, Entscheidungstermin und manuelle Ausnahme je Kurs ergänzen. Bei bestätigter Absage Teilnehmer informieren, Zahlungsanforderungen schliessen und gegebenenfalls Alternativangebote anzeigen.
- Für Absagen wegen zu geringer Teilnahme nur erfolgreich verbuchte Zahlungen dem bestätigten Kurs zuordnen. Vor der Freigabe pro Zahlung Methode, Währung, Originalbetrag, frühere Erstattungen und offenen Erstattungsbetrag anzeigen. Nach dokumentierter Freigabe denselben Zahlungsanbieter mit einer eindeutigen Referenz einmal pro Rückzahlungsauftrag aufrufen. Der Anbieter erstattet über die ursprüngliche Zahlungsart. Fehler, widersprüchliche Belege und Zahlungen ohne passende Anbieterreferenz gehen in die manuelle Prüfung. Auszahlung und bestätigten Status aus Anbieterereignissen abgleichen.
- «Rückerstattungen prüfen» im Buchungskalender zeigt Buchungsbeträge, Zahlungsarten und gespeicherte Zustände. Sie unterscheidet Anbieterabgleich, offene Restbeträge, bereits erstattete Beträge und manuelle Fälle. Die Übersicht löst keine Zahlungen aus.
- Einen serverseitigen, austauschbaren Transport, Testversand an freigegebene Testadressen, statusgeführte Warteschlange, Wiederholversuche, Deduplizierung und Versandverlauf pro Kunde ergänzen. Brevo ist der vorgesehene erste Transport. SPF, DKIM, DMARC und Absender vor der Aktivierung prüfen. Marketing verwendet eine separate Einwilligung. Öffnungs- und Klickmessung erst nach Datenschutzprüfung hinzufügen.
- Optional KI-Textvorschläge als Entwürfe ergänzen. Automatischer Versand, automatische Absagen und produktive Rückerstattungen brauchen jeweils erfolgreiche Tests und ausdrückliche Freigabe.

## Audiothek

- Fabienne verwaltet eigene MP3-, WAV- und M4A-Aufnahmen als Entwürfe und kann vor der Freigabe anhören. Erfasst werden Titel, Beschreibung, Stimme, Titelbild, Kategorie und automatisch erkannte Dauer.
- Aufnahmen lassen sich zum gewünschten Zeitpunkt freigeben, ausblenden und austauschen. Die Dateien liegen in einem privaten Supabase-Storage-Bucket. Mitglieder erhalten den Stream über die Website.
- Kostenlose Aufnahmen sind für Mitglieder abspielbar. Bei kostenpflichtigen Titeln zeigt die Audiothek den Preis. Die Administration kann den Zugriff einem Mitglied zuordnen. Eine automatische Zahlungsabwicklung ist als separater Schritt vorgesehen.
- Die Mitglieder können suchen, nach Kategorien filtern, Favoriten und persönliche Playlists speichern. Der Player für eigene Aufnahmen bietet Tempo, Einschlaftimer und Weiterhören.
- Insight Timer wird über offizielle Widgets und Direktlinks eingebunden. Externe Einträge bleiben kostenlos. KI-Audio ist eine mögliche spätere Quelle.

- Fabienne kann eine Meditation direkt im Browser aufnehmen, pausieren, anhören und als Entwurf speichern. Sie kann die Aufnahme vor dem Speichern herunterladen.

- Fabienne kann bestehende Aufnahmen im Browser bearbeiten, den Pegel angleichen und bei Sprache tiefe Störgeräusche reduzieren. Die Vorschau lässt sich als MP3 herunterladen. Zum Speichern einer Mischung als neuer Entwurf verwendet Fabienne einen freigegebenen Titel aus der privaten Klangbibliothek.

- Meditationstexte lassen sich mit thematischen Vorlagen, Zieldauer und Pausenmarken als private Entwürfe vorbereiten. Die Sprechansicht enthält den gespeicherten Text und die Mikrofonaufnahme, die den Titel des Entwurfs übernimmt.

- Die Meditationsbibliothek bündelt alle Einträge und die Ansichten für veröffentlichte, geplante, archivierte und gelöschte Meditationen sowie Entwürfe. Die Suche lässt sich mit Kategorie, Status, Zugangsart und Erstellungsdatum kombinieren.
- Fabienne kann Titelbilder entfernen und Meditationen inklusive ihrer Medien als unabhängige Entwürfe duplizieren. Der Papierkorb lässt sich wiederherstellen. Bei Archivierung, Papierkorb und Wiederherstellung wird eine geplante oder laufende Freigabe aufgehoben.

### Runa Audio-Studio

- Die vorhandene Meditationsverwaltung, den Mikrofonrecorder, die Tonbearbeitung und die Textentwürfe weiterverwenden. Unterbereiche wie Musik, Klangwelten, Studio, Planung, Statistiken und Einstellungen innerhalb der Meditationsbibliothek bündeln.
- In der privaten Klangbibliothek lädt Fabienne Musik und Naturgeräusche hoch, hört sie an und dokumentiert Herkunft, Lizenznachweis, Bearbeitungsrecht, kommerzielle Nutzung, bezahlte Verbreitung und Namensnennung. Die Veröffentlichung einer daraus gemischten Meditation setzt eine geprüfte Lizenz voraus. Verlangte Namensnennungen erscheinen bei der Meditation. Nach Rücknahme der Lizenzfreigabe wird die Aufnahme für Mitglieder ausgeblendet.
- Vor einer direkten Anbindung die API-Bedingungen und die Rechte am einzelnen Titel getrennt prüfen. Freesound nennt eine gesonderte Lizenz für die kommerzielle API-Nutzung. Pixabay unterscheidet bearbeitete Werke von der Weitergabe einzelner Dateien. Mixkit führt eigene Bedingungen pro Medientyp. [Freesound API](https://freesound.org/docs/api/terms_of_use.html) · [Pixabay-Lizenz](https://pixabay.com/service/license-summary/) · [Mixkit-Musiklizenz](https://mixkit.co/license/modal/musicFree/)
- In der Wellenform kann Fabienne Anfang und Ende der Originalaufnahme auswählen, den Ausschnitt im Original anhören und Ein- und Ausblendungen für die fertige Mischung einstellen. Die bearbeitete Vorschau lässt sich herunterladen und als neuer Entwurf speichern.
- Fabienne regelt den Pegel der Originalaufnahme und die Hintergrundmusik getrennt. Bei Sprachaufnahmen kann die Musik in drei Stufen abgesenkt werden. In längeren Sprechpausen kehrt sie zum gewählten Pegel zurück. Die Analyse läuft im Browser.
- Benannte Arbeitsstände speichern die Schnittpunkte, Blenden und Klangmischung für eine bestimmte Originaldatei. Fabienne kann Varianten öffnen und entfernen. Arbeitsstände schützen ihre Originaldatei im Papierkorb.
- Mehrere unabhängig schneidbare Spuren und wiederverwendbare Vorlagen ergänzen.
- Im Papierkorb kann Fabienne vor der bestätigten Löschung Dateianzahl, Speicher und Verknüpfungen prüfen. Kurse, Playlists, Kompass-Empfehlungen, Meditationstexte, Mitgliedschaftspakete, persönliche Freischaltungen und offene oder abgeschlossene Bestellungen sperren betroffene Einträge. Das Löschprotokoll zeigt offene Dateibereinigungen und ermöglicht einen erneuten Versuch. Fristen und geplante Bereinigungen sind eine spätere Ausbaustufe.
- Nutzung und Speicherbedarf zusammengefasst auswerten. Sprachgenerierung, Transkription und KI-Optimierung erst nach Prüfung von Kosten, Datenschutz und Freigabe anbinden.

### Spätere Ausbaustufen
- Freie KI-gestützte Textentwürfe mit redaktioneller Prüfung
- Personalisierte Empfehlungen und aggregierte Hörstatistik
- Optionale Benachrichtigungen über neue Meditationen

## Runa Lernwelt – Raum für dein persönliches Wachstum

- Die Administration erstellt Kurse mit Kapiteln und Lektionen. Die Reihenfolge lässt sich per Ziehen oder über Schaltflächen ändern. Lektionen können zwischen Kapiteln verschoben werden. Lektionen, Kapitel und vollständige Kursentwürfe lassen sich duplizieren. Kopien erhalten neue Kennungen für ihren Lernfortschritt.
- Der Kursentwurf wird vor der Freigabe geprüft. Mitglieder erhalten die freigegebene Fassung, ihren persönlichen Lernfortschritt und eine Möglichkeit, Kursinhalte und Übungen als Textdatei herunterzuladen.
- Bereits freigegebene Einzelmaterialien können weiter verwendet und bei Bedarf in einen Kurs umgebaut werden.

- In der Mitgliederübersicht der Runa Lernwelt sind Kurse und Einzelmaterial getrennt zugänglich. Der Lernfortschritt zeigt abgeschlossene Lektionen und führt direkt zur nächsten offenen Lektion.
- Auf den bestehenden Kursentwürfen, Freigaben und Lernfortschritten aufbauen. Die Lernwelt soll eigenständig erstellte Online-Kurse, Coaching-Programme, digitale Arbeitsbücher und Lernmaterialien bündeln.
- Kurse und einzelne Lernmaterialien können kostenlos, zum Einzelpreis, im Paket oder über beide Zugangswege angeboten werden. Freischaltungen steuern Lektionen, Lernfortschritt und Textdownloads. Für Mitglieder ohne Zugang zeigt die Lernwelt die Beschreibung und die verfügbaren Angebote.
- Digitale Arbeitsbücher nutzen den Kurseditor, die bestehende Veröffentlichung und dieselben Zugangs- und Verkaufsregeln. In der Lernwelt haben sie eine eigene Übersicht. Berechtigte Mitglieder können Übungen lesen, ihren Lernfortschritt speichern und das gesamte Arbeitsbuch mit Platz für handschriftliche Antworten drucken oder als PDF speichern.
- Mitglieder können private Antworten direkt in digitalen Arbeitsbüchern speichern. Die Antworten bleiben im eigenen Konto lesbar, exportierbar und löschbar, wenn die ursprüngliche Übung geändert oder aus dem Angebot genommen wird.

### Offene Lernwelt-Module

- Den bestehenden Kurseditor um visuelle Inhaltsblöcke, wiederverwendbare Medien, Modulreihenfolge, Kursvorlagen und zeitgesteuerte Freigaben erweitern. Meditationen und Materialdateien referenzieren, damit bereits hochgeladene Dateien mehrfach genutzt werden können.
- Geführte Aufgaben, ein persönliches Tagebuch, Lernziele und die freiwillige Freigabe einzelner Antworten an Fabienne erweitern. Export und Löschung pro Person einplanen.
- Hochladbare Begleithefte mit PDF-Vorschau, persönliche Teilnahmebestätigungen und zusammengefasste Kursstatistiken ergänzen.
- Den Beispielkurs «Zurück zu dir – Deine Reise zu mehr Selbstverbundenheit» als fachlich zu prüfenden Entwurf mit sechs vollständig ausgearbeiteten Modulen, Übungen und Aufnahmetexten anlegen, sobald Arbeitsbuch- und Inhaltsformate vorhanden sind.
- Die Anbindung an Workshops und Coaching nach der vorhandenen Berechtigungslogik umsetzen. Produktive Buchungen, Online-Zahlungen und kostenpflichtige KI-Dienste setzen eine ausdrückliche Freigabe voraus.

## Registrierung, Mitgliedschaften und Verkauf

- Angemeldete Mitglieder können unter «Mein Konto» ihre Profil- und Kontaktangaben ändern und die Einlösung eines Einladungscodes aufrufen.

- Die kostenlose Registrierung ohne Einladung und das Zurücksetzen des Passworts sind vorbereitet. Bei der Anmeldung werden Vor- und Nachname, E-Mail und die bestätigten Dokumentversionen von AGB und Datenschutzerklärung erfasst. Sobald die E-Mail-Adresse bestätigt ist, erhält das Konto die vorhandene Rolle für kostenlose Mitgliederinhalte. Eine separate Willkommens-E-Mail ist noch vorgesehen.
- Der Start auf Render setzt freigegebene AGB- und Datenschutzfassungen, bestätigungspflichtige E-Mail-Anmeldung und einen verifizierten Versand für Bestätigung und Passwort-Reset in Supabase voraus. Für die Freischaltung `RUNA_PUBLIC_REGISTRATION_ENABLED=true`, `RUNA_AUTH_SITE_URL` und die dazugehörige Supabase-Weiterleitung `/mitglieder/auth/bestaetigen` konfigurieren. Die E-Mail-Vorlagen müssen die Bestätigungs- und Reset-Links über die Supabase-Bestätigungsadresse zustellen. Versand und E-Mail-Weiterleitung mit einem freigegebenen Testkonto prüfen.
- Einladungscodes optional halten und ihre nachträgliche Einlösung im Konto ermöglichen. Mitglieder sollen persönliche Kontodaten verwalten und eine Kontolöschung veranlassen können.
- In der Administration lassen sich Mitgliedschaftspakete mit Beschreibung, CHF-Preis und Anzeige für einmalige, monatliche oder jährliche Abrechnung erstellen. Pakete können ausgewählte eigene Meditationen enthalten. Fabienne kann Pakete manuell und bei Bedarf befristet freischalten oder entziehen.
- Einzelpreis und Zugang über ein Paket können beim selben Titel kombiniert werden. Titel können auch ausschliesslich in einem Paket angeboten werden. Bereits bestehende Einzelfreischaltungen bleiben gültig. Das Ausblenden eines Pakets verhindert neue Freischaltungen und lässt bestehende Zuweisungen bis zum Ablauf oder Entzug wirksam.
- Fabienne kann Kurse gemeinsam mit Meditationen in ein Mitgliedschaftspaket aufnehmen. Einzelfreischaltungen für Kurse lassen sich unabhängig vom Paket vergeben und entziehen. Mitglieder können verfügbare Kurse, Meditationen und Pakete unverbindlich anfragen. Die Administration erfasst einen bestätigten Zahlungseingang und schaltet den Zugang im selben Schritt frei. Die Anfrage bewahrt den angezeigten Preis. Automatische Online-Zahlungen folgen separat.

## Runa Natur Kompass

- «Meine Entwicklung» verbindet Wochen-, Monats- und Jahresrückblicke mit Kompass-Vergleich, erreichten Zielen, abgeschlossenen Kursen und Meditationen sowie einem privaten Tagebuch. Workshops und zusätzliche Aufgaben werden von Mitgliedern selbst erfasst. Eigene Meditationen zählen beim Ende der Wiedergabe.
- Fabienne verwaltet Name, Symbol, Begleittext und Bedingung der Auszeichnungen im Kompass-Adminbereich. Aktive Regeln werden beim Öffnen der Entwicklungsübersicht ausgewertet. Karten werden im Browser als PNG oder JPG mit Runa-Natura-Logo und einem QR-Code zum öffentlichen Kompass erstellt. Persönliche Angaben sind freiwillig. Das Teilen wird bewusst vom Mitglied ausgelöst.

- Öffentlicher Ablauf unter `/natur-kompass` und derselbe Kompass im Mitgliederbereich. Gäste erhalten ihre Auswertung direkt im Browser. Mitglieder können Schwerpunkte und ausgewählte Ziele privat speichern und wieder ansehen.
- Abgeschlossene Naturworkshops können für bestätigte Buchungen in der Buchungsverwaltung als besucht vermerkt werden. Bestätigte Teilnahmen erscheinen in «Meine Buchungen» und «Meine Entwicklung» und stehen als eigene Auszeichnungsbedingung zur Verfügung. Selbst erfasste Workshops werden separat gezählt. Im privaten Kennzahlenbereich werden bestätigte Workshop-Buchungen nach Abschlussmonat zusammengefasst.
- Die Teilen-Funktion ist auch direkt nach einer Kompass-Auswertung, bei gespeicherten Auswertungen und am einzelnen Entwicklungsziel verfügbar. Freiwillige Angaben werden vor dem Erstellen der Karte ausgewählt. Der QR-Code verlinkt einen öffentlich verfügbaren Kompass.
- Einzelauswahl, Skalen, Ja-/Nein- und Bildfragen führen nach der Antwort direkt weiter. Der Zurück-Button bleibt verfügbar. Freiwillige Einzelauswahlen lassen sich überspringen. Mehrfachauswahl, Ziele und Freitext werden bewusst bestätigt.
- Fabienne kann mehrere Kompasse als Entwürfe anlegen, duplizieren, testen und veröffentlichen. Titel, Einleitung, Themen, Ziele, Fragen, Gewichtung, Bedingungen und Empfehlungen sind redaktionell bearbeitbar. Öffentliche Kompasse können in der Hauptnavigation und auf der Startseite erscheinen.
- Empfehlungen können veröffentlichte Seiten, verfügbare Angebote, Lerninhalte, Meditationen und Pakete verlinken. Preise und Zugangsstatus stammen aus den jeweiligen Angebotsdaten. Buchungslinks werden nur bei aktiver Online-Buchung und buchbarem Termin angeboten.
- Aus gespeicherten Auswertungen können Mitglieder gewählte Ziele, Vorschläge oder Schwerpunkte einzeln in ihren privaten Entwicklungsplan übernehmen. Sie können auch eigene Ziele und nächste Schritte erfassen. Datierte Fortschrittseinträge und persönliche Notizen bilden den Verlauf für jedes Ziel.
- Gäste können eine berechnete Auswertung auf demselben Browser bis zu 24 Stunden vormerken. Nach der Anmeldung oder einer verfügbaren Registrierung speichern sie diese auf ausdrücklichen Wunsch im eigenen Konto. Bei einer neu veröffentlichten Kompass-Fassung können sie die Auswertung erneut durchführen.
- Mitglieder können zwei der jüngsten 40 gespeicherten Auswertungen desselben Kompasses vergleichen. Die Ansicht zeigt Schwerpunkte und gewählte Ziele. Punktedifferenzen werden nur für vergleichbare Schwerpunkte derselben Kompass-Fassung angezeigt.
- Veröffentlichte digitale Arbeitsbücher können im Kompass einzeln ausgewählt werden. Die Empfehlungen übernehmen ihre Preise und die Freischaltungen aus der Lernwelt. Shopprodukte anschliessen, sobald ein Produktkatalog verfügbar ist.

## Persönlicher Naturzykluskompass

- Perspektivisch als installierbare Web-App unter `/naturzykluskompass` mit gemeinsamem Runa-Natura-Konto planen. Mobil nutzbar, mit dem unveränderten Runa-Natura-Logo und eigenständiger Navigation für Heute, Zyklus, Mondkompass, Kalender, Seelentagebuch, Schatzkiste und Profil.
- Die erste Version verbindet ein persönliches Zyklusrad mit den inneren Jahreszeiten, astronomischen Mondphasen, tropischen Mondzeichen und Wechselzeiten. Mond- und saisonale Begleitung können auch unabhängig vom Zyklus genutzt werden. Zyklusphasen sind Schätzungen zur persönlichen Orientierung.
- Redaktionelle Beschreibungen, Impulse, Reflexionsfragen und Bilder sollen im CMS bearbeitbar sein. Eine regelbasierte Tagesübersicht kann diese Inhalte nach den gewählten Themen, Zyklus, Mond und Jahreszeit zusammenstellen. Beobachtungen, astronomische Daten und symbolische Deutungen bleiben als solche erkennbar.
- Journal mit freien Einträgen und freiwilligen Fragen, Dankbarkeitsjournal, Stimmung und Verlauf als persönliche Funktionen vorsehen. Kalender, Erinnerungen, Favoriten und Schatzkiste später ergänzen.
- Zyklus- und Tagebuchdaten getrennt von Community, Shop und redaktionellen Inhalten halten. Nur der Person selbst Zugriff auf ihre Einträge geben. Eigene Exporte und Löschungen von Anfang an vorsehen. Persönliche Inhalte aus öffentlichen Caches und Push-Nachrichten heraushalten.
- Next.js unterstützt das Web-App-Manifest. Für Mondphase und Mondposition kommt die JavaScript-Bibliothek [Astronomy Engine](https://github.com/cosinekitty/astronomy) infrage. Berechnete Zeichenwechsel vor der Umsetzung anhand von Referenzdaten und Zeitzonenwechseln prüfen. [JPL Horizons](https://ssd.jpl.nasa.gov/planets/orbits.html) ist als Referenz für die astronomischen Positionen geeignet. UTC-Zeitpunkte getrennt von der lokalen Anzeige halten.

- Für den Einstieg die bestehende Website und das gemeinsame Konto nutzen. Der geschützte Teil erhält eigene Berechtigungen und einen getrennten Datenbestand. Die Offline-Funktion zunächst auf öffentliche Oberflächenelemente beschränken. Synchronisierung, Aufbewahrung, Löschung aus Sicherungskopien und Betriebskosten vor einer Freigabe mit echten Gesundheitsdaten festlegen.
- Für einen technischen Prototyp die astronomischen Berechnungen lokal ausführen und redaktionelle Impulse regelbasiert zuordnen. Hosting, Datenbank, Sicherungen, E-Mail und Wartung sind die wesentlichen laufenden Kostenpositionen. Eine Aufwandsschätzung für die erste Version braucht einen definierten Umfang für Journal, Kalender, redaktionelle Verwaltung, Export und Löschung.

## Menüverwaltung

- Fabienne ordnet Menüpunkte ausdrücklich der Hauptnavigation, dem Hamburger-Menü, dem Footer und dem Mitgliederbereich zu. Die Reihenfolge und Untermenüs gelten jeweils für den zugeordneten Bereich. Nicht zugeordnete Einträge bleiben im Entwurf verfügbar.
- Das Smartphone kann das konfigurierte Hamburger-Menü, eine Zusammenführung ohne doppelte Links oder eine eigene Navigation anzeigen. Sichtbarkeit lässt sich pro Gerät, Anmeldestatus und Mitgliedschaftspaket einstellen.
- Die Verwaltung bietet eine Geräte- und Zielgruppenvorschau, Entwurfsspeicherung und eine bewusste Veröffentlichung. Die vorherige veröffentlichte Struktur lässt sich als Entwurf übernehmen.

## KI-Unternehmenszentrale

- Die Verwaltung unter `/admin/ki-unternehmenszentrale` verwendet den vorhandenen Runa-Adminzugang. 15 Agentenprofile, Modellzuordnungen und Anbieter werden für Runa Natura in Supabase gespeichert. Das Aktivitätsprotokoll erfasst Einstellungen und technische Modellaufrufe ohne Aufgaben- oder Antworttexte.
- Die Modellaufrufe lassen sich nach Anbieter, Modell, Agent, Aufrufart und Ergebnis filtern. Neue Einträge erfassen Laufzuordnung, Versuch, Datenstufe, externe Freigabe, gemessene Dauer und gemeldete API-Kosten. Zusammengehörige Versuche können gemeinsam geöffnet werden.
- OpenRouter, kompatible HTTPS-Dienste und freigegebene lokale Dienste verwenden denselben Modellkatalog. API-Schlüssel werden serverseitig verschlüsselt. Bei einem Wechsel der Anbieteradresse muss der Schlüssel neu hinterlegt werden. Externe API-Ursprünge ausserhalb von OpenRouter benötigen eine Freigabe in `RUNA_AI_PROVIDER_ORIGINS`; lokale Dienste in der Render-Installation benötigen einen freigegebenen HTTPS-Ursprung in `RUNA_AI_LOCAL_ORIGINS`.
- Im Unternehmenswissen lassen sich Einträge mit Kategorien, Datenstufen und Herkunft speichern, durchsuchen, freigeben und archivieren. Die Agentenvorschau zeigt die neuesten passenden Freigaben für einen aktiven Agenten. Auszüge dieser Einträge können ausschliesslich in einem lokalen Modelltest verwendet werden. Freitexte aus Wissenseinträgen werden von Modellaufgaben getrennt gekennzeichnet.
- Die Kennzahlenübersicht zeigt drei, sechs oder zwölf Schweizer Kalendermonate mit digitalen Bestellanfragen, als bezahlt bestätigten digitalen Bestellungen, erfassten Buchungen und Modellaufrufen. Testbuchungen sind ausgeschlossen. Terminplanung und aktive Pakete werden als aktuelle Bestandskennzahlen gezeigt. Die Datenbank gibt nur Summen und Anzahlen an berechtigte Admin-Konten zurück.
- Die Kennzahlen enthalten veröffentlichte Inhalte der Lernwelt und Audiothek, geplante Meditationen, Mitglieder mit gespeichertem Fortschritt in einer aktuellen Lernfassung sowie aktuell sichtbare Community-Beiträge und Antworten pro Erstellungsmonat. Für einen manuellen Modellbericht werden diese Kennzahlen nur nach Auswahl und mit einem für vertrauliche Daten freigegebenen lokalen Modell einbezogen.
- Der Business-Analyst zeigt Hinweise zu offenen Bestellungen, geplanten Terminen, Veränderungen zwischen zwei abgeschlossenen Monaten und Modellfehlern. Für einen manuellen Modellbericht verwendet er nur die ausgewählten Bestell-, Kalender- und Mitgliederaggregate. Ein externer kostenloser Anbieter erfordert die Bestätigung für den einzelnen Aufruf.
- Im Adminbereich «Aufgaben & Freigaben» können Hinweise und Modellberichte des Business-Analysten als Empfehlungen übernommen und mit Priorität, Zieldatum, Admin-Konto und KI-Agent erfasst werden. Die Freigabe führt in den Status «Geplant». Bearbeitung, Abschluss, Fehlschlag, Ablehnung und Archivierung werden manuell erfasst und mit Konto, Zeit und optionaler Notiz protokolliert.
- Für eine freigegebene Aufgabe in Bearbeitung können Admins einen Lauf mit zwei Agenten starten. Der zugewiesene Agent erstellt einen Vorschlag. Ein zweiter Agent prüft ihn anhand derselben Aufgabenfassung. Die Ergebnisse bleiben privat in der Aufgabe. Der Lauf verwendet nur freigegebene lokale Modelle und erfasst Vorschläge zur menschlichen Prüfung.
- Manuelle Modellaufrufe und Parallelvergleiche setzen eine explizite Datenstufe voraus. Der Pilot lässt nur lokale Aufrufe und eindeutig kostenlose OpenRouter-Modelle zu. Beim manuellen Routing und Parallelvergleich wird jeder externe Anbieter für den einzelnen Lauf ausgewählt. Ein Ersatzmodell darf nur innerhalb derselben Datenstufe und bei einem ausdrücklich freigegebenen Anbieter einspringen. Änderungen an der KI-Konfiguration machen eine neue externe Freigabe erforderlich. Automatisch ausgeführte Agentenläufe, weitere Unternehmensdatenquellen und kostenpflichtige Aufrufe sind weitere Arbeitsschritte.
- Anbieter und Agenten können verbindliche Aufruflimits für Schweizer Kalendermonate erhalten. Jeder zugelassene Modellversuch zählt ab dieser Version, auch bei einem Fehler des Modells. Die Limitprüfung erfolgt vor dem Versand und zählt Anbieter und beteiligte Agenten in derselben Datenbanktransaktion. Geldbudgets bleiben Vorgaben für einen späteren Abrechnungspfad.
- In der Laufplanung können Admins einem aktiven Agenten mit wiederkehrendem Intervall einen Starttermin geben und die Planung pausieren. Ein fälliger Termin lässt sich einmalig als Empfehlung für den bestehenden Freigabeprozess übernehmen. Der nächste Termin orientiert sich am ursprünglichen Datum und wird in Schweizer Zeit berechnet. Modellaufrufe erfolgen weiterhin manuell.
