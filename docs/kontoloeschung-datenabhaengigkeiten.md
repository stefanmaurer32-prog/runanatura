# Datenabhängigkeiten bei einer Kontolöschung

## Technische Bestandsaufnahme

Die Abfrage vom 6. Dezember 2026 hat ausschliesslich die Tabellenstruktur des verbundenen Projekts gelesen. Sie hat keine Kundenzeilen geprüft oder geändert. Die folgende Übersicht beschreibt die Wirkung der aktuell hinterlegten Fremdschlüssel, falls der zugehörige Auth-Benutzer gelöscht wird.

| Datenbereich | Beobachtetes Verhalten | Vor einer Löschung zu klären |
| --- | --- | --- |
| Profil, Rollen und Mitgliedschaftszuordnungen | Direkt verknüpfte Zeilen haben `ON DELETE CASCADE`. | Aktive Zugänge, laufende Abos und externe Abrechnung separat prüfen. |
| Lernwelt, Audiothek, Kompass und persönliche Entwicklung | Viele direkt verknüpfte Tabellen haben `ON DELETE CASCADE`. Aufgaben und Fortschrittseinträge werden teilweise über die übergeordneten Ziele verknüpft. | Abhängige Dateien, separat gespeicherte Exporte und Daten bei externen Diensten prüfen. |
| Buchungen | `bookings.user_id` wird auf `NULL` gesetzt. Namen, E-Mail-Adresse und Zahlungsreferenzen stehen in separaten Feldern. | Festhalten, welche Daten weiterhin benötigt werden und welche Inhalte entfernt werden können. Offene Vorgänge separat prüfen. |
| Digitale Bestellungen | `runa_digital_orders.user_id` wird auf `NULL` gesetzt. Kunden-E-Mail und Zahlungsreferenzen bleiben in der Bestellzeile. | Rechnungs- und Zahlungsbezug sowie den Bearbeitungsstand prüfen. |
| Forumbeiträge und Antworten | Die Autoren-ID wird auf `NULL` gesetzt. Anzeigename und Freitext bleiben in der Zeile. | Anzeigename und möglicherweise im Text enthaltene Angaben prüfen. Antworten anderer Mitglieder berücksichtigen. |
| Einladungen | Der Fremdschlüssel `redeemed_by` wird auf `NULL` gesetzt. Die Einladung enthält eine eigene E-Mail-Adresse. | Zugehörige Einladungen und gespeicherte Adressen separat prüfen. |
| Dokumentveröffentlichung | `legal_document_versions.published_by` ist mit `ON DELETE RESTRICT` verknüpft. | Der Kundenvorgang ist für Mitglieder vorgesehen. Administratorkonten benötigen einen eigenen Ablauf. |
| Dateiablage | `storage.objects` enthält Eigentümerfelder. | Die Übersicht zählt Dateien nach Konto-Eigentümerfeld. Den Umgang je Objekt vor der Ausführung festlegen. |
| Datenschutzvorgang | Der Entwicklungszweig setzt die Konto-ID im Vorgang auf `NULL`. Die Falldokumentation hat eigene Felder. | Zugriff, Aufbewahrung und spätere Bereinigung der Falldokumentation festlegen. |

Die Löschprüfung zählt auch unverbundene Buchungen und digitale Bestellungen, deren Adresse mit der aktuell bestätigten Konto-E-Mail übereinstimmt. Treffer werden als mögliche Zuordnungen angezeigt. Datensätze mit einer fremden Konto-ID werden dabei nicht berücksichtigt.

Die Freigabe zur Löschvorbereitung speichert die geprüften Datensatz-Anzahlen und den Identitätsprüfschritt. Weichen diese später ab oder fehlen prüfbare Werte, markiert der Adminbereich die Freigabe zur erneuten Prüfung. Gleiche Anzahlen belegen keine Übereinstimmung der Inhalte.

## Abnahme der Ausführung

- Mit synthetischen Konten prüfen, welche Zeilen und Speicherobjekte nach der Ausführung tatsächlich vorhanden sind. Dabei auch Datensätze berücksichtigen, die nur über eine E-Mail-Adresse oder bei einem externen Dienst zugeordnet sind.
- Die zuletzt dokumentierte Löschentscheidung sowie die Zuordnung und Identitätsprüfung unmittelbar vor der Ausführung erneut prüfen. Eine veraltete oder zurückgezogene Freigabe darf keine Ausführung auslösen.
- Den Ablauf so protokollieren, dass Teilschritte überprüfbar und Wiederholungen nach Fehlern möglich sind. Den Vorgang erst nach erfolgreicher Nachkontrolle als abgeschlossen kennzeichnen.
