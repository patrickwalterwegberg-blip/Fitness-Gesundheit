# Paket 1V – Persönlichen Onboardingplan vor Lesemarkierung prüfen

Stand: 30.11.2026. Ausgangsstand lokal und auf GitHub `main`: `b38b73a92db3715d418020508e6275086e15def7`. Das aktive Ziel ist ein vollständig nutzbarer Unternehmenshub für alle sieben Studios; die Arbeit läuft paketweise ohne erneute „Weiter“-Aufforderung. Schwarz-Gold, deutsche Du-Ansprache und zurückgestellte generative KI bleiben erhalten. SQL 019 ist am 30.11.2026 vom Nutzer als erfolgreich ausgeführt gemeldet; eine unabhängige gehostete Rollenprüfung folgt daraus nicht. SQL 017 sowie echte Rollen-/Geräte-/Backupabnahmen bleiben unbestätigt.

## Bestätigte Fehler

P2: Onboardingbenachrichtigungen markierten den Hinweis gelesen und wechselten zur Lernansicht, bevor der persönliche Plan geprüft wurde. Fehlende, entzogene oder falsche Ziele wurden erst dort gemeldet. Ein Browserfall auf dem unveränderten Ausgangscode reproduzierte den bereits geschlossenen Glockendialog statt des Zielhinweises.

Außerdem wurde nur eine primitive Plan-ID weitergereicht. Nach Plan A → manuell Plan B → erneuter Klick derselben A-Meldung blieb B ausgewählt. Nach Plan A → „Meine Kurse“ → dieselbe A-Meldung blieb die Kursansicht aktiv, weil der gewünschte initiale Ansichtswert unverändert war. Die unabhängige Quellprüfung bestätigte beide Fälle.

## Kleine Änderung

- Ein gezielter Vorabcheck verwendet das bestehende `my_onboarding()`. Diese lesende Schnittstelle liefert die aktuellen eigenen Pläne unter bestehendem Serverrecht. Plan-ID und lernende Person müssen zum aktuellen Konto passen; eine Verwaltungsansicht fremder Pläne wird dadurch nicht freigeschaltet.
- Fehlende Erweiterung 012 wird als Onboardinghinweis benannt, ohne fälschlich die Kalendererweiterung 010 zu verlangen. Ein unbekanntes oder nicht mehr sichtbares persönliches Ziel bleibt ungelesen und die Glocke offen.
- Workspace prüft den erkannten Sitzungs-/Rechte-/Ansichtskontext vor und nach dem Lesemarkierungsaufruf. Das ist keine atomare Rücknahme bereits berechtigt empfangener Daten; der Aufruf liefert weiterhin keinen Zähler betroffener Zeilen.
- Jeder erfolgreiche Klick erzeugt ein neues Fokusobjekt. Academy wechselt damit auch beim zweiten Aufruf zur persönlichen Onboardingansicht. Onboarding wählt bei jedem neuen Öffnungsauftrag und beim zugehörigen Wechsel zur persönlichen Ansicht erneut die Plan-ID und lädt seine aktuelle persönliche Liste nach. Ein alter persönlicher Fokus wird nicht auf die Team-Verwaltungsansicht übertragen. Die primitive ID für bestehende Dashboardlinks bleibt kompatibel.
- Academy wird dafür nicht vollständig neu gemountet. Bestehende Kurs-/Quizangaben werden durch die neue Fokussteuerung nicht pauschal verworfen. Die vorhandenen Query-Abbruchgrenzen verhindern, dass ältere Listenantworten den neuen Abruf überschreiben.

Keine neue SQL-Datei, keine Rechte-/Rollenausweitung, keine Zuweisung oder Erledigung durch das Öffnen, kein Modellzugang und kein Designumbau. SQL 012 verschickt die Zuweisungsmeldung an die lernende Person; automatische zusätzliche Mentormeldungen werden hier nicht eingeführt.

## Prüfung

Browserfälle decken fehlendes Ziel, fehlende Bereichsfreigabe, Serverfehler, Lesemarkierungsfehler, fehlende 012, genaue persönliche Auswahl, fremden DTO-Lernenden, Wiederöffnung nach Plan B und Kursansicht, neu zugewiesenen Plan bei veralteter Liste, eigenen Plan einer Leitung, Kontextwechsel während Lookup/Markierung, Quizentwurf und mobile Ansicht ab. Negativprüfungen protokollieren alle RPC-Namen, damit unerwünschte Verwaltungs-/Schreibaufrufe tatsächlich erkannt werden.

Die gezielte Reihe mit **46 Browserfällen** bestand, darunter 17 neue Onboardingziel-Fälle und die bisherigen 29 Onboardingfälle. Der vollständige Datenbank-/Modelllauf bestand mit **249 Tests**. Die unabhängige Quellprüfung fand vor der endgültigen Abnahme den Moduswechsel `manage → mine`, der die Ziel-ID zurücksetzen konnte; Fokusabhängigkeiten und ein älterer eigener Zielplan hinter einem anderen Plan sichern diesen Übergang jetzt ab. Der Testrecorder erfasst sämtliche RPC-Namen; konkrete Kurs-/Legacy-Testselektoren und die Wartebedingung für den tatsächlich erkannten Scopewechsel wurden vor dem grünen Lauf korrigiert. Die finalen 17 neuen Zielprüfungen bestanden zusätzlich mit vollständig bedienten leeren Lerntabellen und ausdrücklicher Prüfung, dass positive Fälle keine Fehlermeldung zeigen. Ein zunächst gestarteter unabhängiger Browserlauf wurde für diese reine Fixture-Präzisierung abgebrochen und nicht als Abnahme gezählt. Die neu gestartete unabhängige vollständige Abnahme auf dem endgültigen eingefrorenen Stand bestand mit **451 Browserfällen, 249 Datenbank-/Modelltests, 13 Zugriffsdiensttests, 9 Mock-Assistenttests, erfolgreichem Build und bestandenem Produktionstest**. Alle 198 Kerndateien waren vor und nach sämtlichen Läufen in Arbeitskopie und Prüfkopie hashgleich. Zehn lokale Dokumentationslinks sowie der 390-Pixel-Screenshot wurden geprüft; die positiven Zielansichten enthalten keinen globalen Kursfehler. Vier gezielte Fälle scheiterten in einer separaten frischen Kopie mit bytegleichen Ausgangsquellen aus `b38b73a` genau wie erwartet: fehlendes Ziel, Wiederöffnung nach Plan B, Wiederöffnung aus Kursen und Wechsel aus Verwaltung zu einem älteren eigenen Ziel. Der neue GitHub-Veröffentlichungslauf wird erst nach seinem tatsächlichen Abschluss bestätigt. Browser-/Mailantworten sind simuliert; lokale PostgreSQL-/PGlite-Prüfungen bestätigen keine gehostete Installation oder echte Handyabnahme.

## Manuelle Prüfung

Nach bestätigter Bereitstellung den Hub neu laden und eine vorhandene persönliche Onboardingmeldung öffnen. Den richtigen Plan prüfen. Danach einen anderen eigenen Plan oder „Meine Kurse“ wählen und dieselbe Meldung nochmals öffnen. Erwartet wird wieder der zugehörige persönliche Plan. Wenn keine passende Meldung existiert, bleibt diese Prüfung offen; keine reale Zuweisung oder Erledigung nur für einen Nachweis erzeugen.

Es ist keine neue SQL-Ausführung für dieses Paket erforderlich. Die frühere 019 für Feedback wurde vom Nutzer als erfolgreich ausgeführt gemeldet; die tatsächliche Rollenabnahme und die übrigen offenen Betreiberbelege bleiben separat.

## Rückweg

Geprüften Frontend-Ausgangsstand `b38b73a` nach regulärer Prüfung erneut bereitstellen. Keine Datenbankrückmigration. Dabei kehren die alten Onboardinglink-Einschränkungen zurück; kein automatischer Rollback.

## Veröffentlichungsnachtrag 30.11.2026

Commit `8f98d04a10c30f3495dca79e86b308a033a5ccb4` wurde mit [Workflow 46361676172](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46361676172) erfolgreich bereitgestellt. Im exakten Commitlauf bestanden 451 Browserfälle und der Produktionstest. Die Veröffentlichung belegt keine echte Rollen-/Geräte-/Postfach- oder Wiederherstellungsabnahme. Das Unternehmensziel bleibt aktiv.
