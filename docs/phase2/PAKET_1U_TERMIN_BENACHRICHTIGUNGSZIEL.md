# Paket 1U – Termin aus der Glocke vor dem Gelesen-Markieren prüfen

Stand: 29.11.2026. Lokale und GitHub-Ausgangsversion: `a757452c119d05a6274995d03e025e0c60f117cf`. Der Nutzer hat SQL 018 und das fehlerfreie Öffnen der Glocke gemeldet. SQL 019 ist weiterhin nicht als ausgeführt bestätigt. Backup-/Programmprüfung bleibt auf Nutzerwunsch übersprungen; echte Sicherung, Restore und Rollenabnahme bleiben offen. Generative KI bleibt zurückgestellt.

## Bestätigter Fehler und Ziel

P2: Terminbenachrichtigungen wurden bislang gelesen markiert und wechselten zum Kalender, bevor der zugehörige Termin geladen wurde. War das Ziel inzwischen entfernt oder nicht mehr lesbar, folgte der Fehler erst nach dem Bereichswechsel; die Meldung war bereits gelesen und kein Termindialog offen. Unabhängige Quellprüfung bestätigte die Reihenfolge. Ein Browserfall auf der unveränderten Ausgangsanwendung reproduzierte den fehlenden Fehlerhinweis in der Glocke bei nicht mehr vorhandenem Ziel.

## Kleine Änderung

- `calendarEventDetail` in `schedule-model.js` lädt exakt eine `calendar_events`-ID mit `maybeSingle`, Abbruchsignal und Identitätsprüfung. Das bestehende Tabellen-RLS entscheidet über den Zugriff. Unbekannte/nicht sichtbare Ziele bleiben ohne Unterscheidung nicht verfügbar.
- `TeamWorkspace` führt diesen Lookup vor der Lesemarkierung aus. Derselbe Sitzungs-/Rechte-/Ansichtskontext muss nach dem Lookup und nach bestätigter Markierung weiterhin gelten. Wird währenddessen ein geänderter Sitzungs-/Rechte-/Ansichtskontext erkannt, öffnet der vorbereitete Termin nicht. Der Lesemarkierungsaufruf liefert keinen Zähler betroffener Zeilen; dies ist keine atomare Rücknahme bereits berechtigt empfangener Daten und verspricht keine sofortige Übertragung jeder serverseitigen Rechteänderung.
- `TeamSchedule` erhält den bereits geprüften Datensatz und öffnet ihn am passenden Berliner Datum. Es gibt keinen zweiten Detailrequest im Hintergrund, der einen Entwurf oder ein anderes Ziel überschreiben könnte. Der Formularschlüssel folgt der Termin-ID, damit `defaultValue`-Felder zu genau diesem Termin gehören.
- Wiederöffnen gelesener Einträge, andere Monate, Listenfilter und Ziele jenseits der ersten 25 Tageszeilen bleiben berücksichtigt. Abgesagte Termine werden beim gezielten Lesen nicht ausgefiltert, damit Absagehinweise erreichbar bleiben.
- Bestehende Bearbeitungsregeln bleiben erhalten: Mitarbeiter sehen fremde Studiotermine gegebenenfalls nur lesend, private Erstellertermine mit ihrem bestehenden Erstellrecht bearbeitbar. Fremde private Termine bleiben serverseitig auch für Admin unsichtbar. Die Änderung löst beim Öffnen keine Terminspeicherung oder Absage aus.

Kein SQL, keine Datenbereinigung, keine Änderung von Rollen/Rechten oder Design. Bestehende Kalendererweiterung 010 und spätere installierte Korrekturen bleiben erforderlich; ältere SQL-Komplettpakete dafür nicht erneut einspielen.

## Prüfung

Die gezielten Browserfälle prüfen fehlendes Ziel, verweigertes Lesen, fehlgeschlagenen Serverabruf, fehlgeschlagene Lesemarkierung, genaues Ziel außerhalb der ersten Listenseite, Berliner Monatswechsel, wiederholtes Öffnen, vorhandenen Studiofilter, Team-/Privatrechte, Absagehinweis, Rechtewechsel während Lookup beziehungsweise Lesemarkierung und mobile Darstellung. Der Supabase-Client wiederholt vorübergehend fehlgeschlagene GET-Abfragen bereits automatisch; der Netzfehlerfall berücksichtigt diese vorhandene Wartezeit, statt neue Wiederholungslogik einzuführen.

Die betroffene Browserreihe bestand mit **37 Fällen**. Nach unabhängigen Testhinweisen wurde der Studiofilterfall auf einen tatsächlich anderen Standort umgestellt und das Ausbleiben von Termin-Schreibaufrufen ausdrücklich geprüft; die endgültigen **12 neuen Terminlink-Fälle** bestanden ebenfalls. Der erste Netzfehler-Test wartete kürzer als die vorhandene automatische GET-Wiederholung des Supabase-Clients. Nach Berücksichtigung dieser Wartezeit bestand der Fall ohne Änderung der produktiven Wiederholungslogik. Der vollständige Datenbank-/Modelllauf bestand mit **249 Tests**. Die unabhängige vollständige Abnahme auf einer eingefrorenen Kopie bestand mit **434 Browserfällen, 249 Datenbank-/Modelltests, 13 Zugriffsdiensttests, 9 Mock-Assistenttests, erfolgreichem Build und bestandenem Produktionstest**. Alle 197 Kerndateien entsprachen dem eingefrorenen Manifest; zehn lokale Dokumentationslinks wurden geprüft. Der 390-Pixel-Screenshot zeigt den bestehenden Schwarz-Gold-Dialog ohne seitlichen Überlauf und mit erreichbarem Schließen. Die nativen Datumseingaben erscheinen in diesem Chromium trotz deutscher Testlocale im US-Format; der geprüfte ISO-Wert und Berliner Tag sind korrekt. Eine Aussage zur Datumsdarstellung auf echten Handys folgt daraus nicht. Der alte Ablauf wurde zusätzlich in einer separaten frischen Kopie von `a757452` unabhängig reproduziert: ein erwarteter Fehlschlag, weil die Glocke samt Ziel-Fehlerhinweis bereits geschlossen war. Die drei relevanten Baselinequellen entsprachen bytegenau dem Ausgangscommit; es war kein Testserverfehler. Der neue GitHub-Veröffentlichungslauf wird erst nach seinem tatsächlichen Abschluss bestätigt. Browser und Produktionstest verwenden simulierte Backendantworten; bestehende lokale PostgreSQL-/PGlite-Tests prüfen die unveränderten Kalender-RLS-Regeln. Dies bestätigt keine aktuelle gehostete Rechtekonfiguration und kein echtes iPhone-/Android-Gerät.

## Manuelle Prüfung und offene Punkte

Nach bestätigter Veröffentlichung den Hub neu laden und eine vorhandene Terminbenachrichtigung öffnen. Den Titel, Berliner Tag und die vorhandenen Bearbeitungsrechte prüfen. Schließen und denselben gelesenen Eintrag nochmals öffnen. Eine bereits vorhandene Absage zeigt ihren Hinweis. Dafür keine realen Termine nur zum Test anlegen, absagen oder fremde Mitarbeiterzuordnungen entfernen. Ohne passende bestehende Meldung bleibt die Prüfung offen.

Für dieses Paket ist keine neue SQL-Ausführung nötig. Die frühere SQL-Datei 019 betrifft ausschließlich Feedbacklinks; deren gehostete Aktivierung bleibt unbestätigt. Auch Erweiterung 017, echte Rollen-/Studioabnahme sowie Backup und Wiederherstellung bleiben separat offen.

## Rückweg

Zum geprüften Frontend-Ausgangsstand `a757452` zurückkehren und vor erneuter Bereitstellung regulär testen. Es gibt keine Datenbankmigration zurückzunehmen. Dabei kehrt die ältere Reihenfolge mit später Zielprüfung zurück; kein automatischer Rollback.

## Veröffentlichungsnachtrag

Commit `b38b73a92db3715d418020508e6275086e15def7` wurde mit [Workflow 46311106454](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46311106454) erfolgreich bereitgestellt. Im exakten Commitlauf bestanden 434 Browserfälle und der Produktionstest. Eine echte Termin-/Geräte-/Rollenabnahme folgt daraus nicht.
