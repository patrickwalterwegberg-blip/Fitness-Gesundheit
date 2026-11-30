# Paket 1W – Chatkanal aus der Glocke öffnen

Stand: 30.11.2026. **Unabhängig abgenommen und als `07243b6` erfolgreich veröffentlicht; Workflow und Bereitstellung siehe Nachtrag unten.** Isolierte Arbeitskopie `/tmp/teamhub-paket1w-dev-k17mqiyj`, Branch `codex/1w-chat-targets-20261130`, Ausgangsstand `8f98d04`. Der Implementierungs-Agent änderte nur diese Arbeitskopie; nach unabhängiger Quellprüfung übernahm der Lead die sechs geprüften Dateien in den Hauptcheckout. Der abschließende QA-Lauf verwendete einen eingefrorenen separaten Stand.

## Ziel und bestätigte Ausgangsfehler

„Chat öffnen“ prüft den konkreten Kanal unter den aktuellen Zugriffsrechten, bevor die Meldung als gelesen bestätigt wird. Eine erneut geöffnete gelesene Meldung führt wieder zu ihrem Kanal, auch wenn dazwischen ein anderer Kanal gewählt wurde. Entwürfe bleiben je Kanal erhalten.

Zwei lokale Browserfälle scheiterten auf unveränderten Anwendungssourcen aus `8f98d04` genau an diesen Erwartungen:

- Ein fehlender Kanal schloss die Glocke und wechselte in den Chat, statt die Meldung ungelesen mit einem verständlichen Fehler offenzuhalten.
- Bereits gelesene Meldung für A → manuell Kanal B → dieselbe Meldung für A: Die Ansicht blieb bei B. Der bisherige Effekt hing nur an der primitiven Kanal-ID.

Die Ausgangsprüfung nutzte ausschließlich synthetische Backendantworten; ihr Fehlerlog liegt unter `/tmp/teamhub-1w-baseline.log`, Screenshots und Fehlerkontexte unter `/tmp/teamhub-1w-baseline-evidence`.

## Änderung

- `src/team-communication.js`: `chatNotificationTarget()` verwendet ausschließlich die vorhandene geschützte Funktion `public.team_chat_inbox()` aus [007_chat_feedback_access.sql](../../backend/supabase/007_chat_feedback_access.sql). Ein fehlender Funktions-/Tabellenstand erklärt lokal Erweiterung 007, statt einen Kalenderhinweis auf 010 auszulösen. Ein nicht enthaltener Zielkanal meldet: „Dieser Chatkanal ist nicht mehr verfügbar. Aktualisiere deine Benachrichtigungen.“ Keine neue SQL-Datei oder Berechtigung.
- `src/TeamWorkspace.jsx`: Vor der Lesemarkierung wird die aktuelle Inbox abgefragt und die exakte `channel_id` geprüft. Identität, Scope-/Bereichskontext und Abbruchsignal werden nach der Abfrage und beim späteren Commit erneut geprüft. Jeder erfolgreiche Klick übergibt ein neues `focusChat`-Objekt.
- `src/team-communication.js`: Vor dem Preflight erzeugt `inbox.checkpoint()` eine Grenze in der fortlaufenden Startreihenfolge. Es invalidiert und bricht nur bis dahin gestartete Hookabfragen ab. Später gestartete Abfragen laufen weiter. Erfolgreiche Inboxantworten und ausdrückliche 42501-Sperren behalten ihre Startnummer als autoritativer Snapshot. `inbox.accept()` übernimmt den Preflight nur, wenn kein neuerer Snapshot vorliegt: Ein neuerer erlaubter Kanal bleibt mit seinen neueren Titeln und Unread-Zählern erhalten; ein neuerer Entzug verweigert die Navigation. Bloße Netzfehler sind kein nachgewiesener Entzug, ihr Fehlerhinweis bleibt erhalten. Eine noch laufende neuere Abfrage wird durch den Commit weder abgebrochen noch invalidiert.
- `src/TeamChat.jsx`: Der Fokus hängt am einmaligen Auftragsobjekt. Manuelle Kanalwahl bleibt nach späteren gewöhnlichen Inboxaktualisierungen bestehen. Der Entzugseffekt prüft die nach vorherigen Stateupdates tatsächlich aktuelle Auswahl funktional, damit ein gültiger neuer Fokus auf A nicht durch die im alten Render noch ausgewählte, inzwischen entfernte B-Auswahl gelöscht wird. Der Chat wird dafür nicht neu gemountet; Entwürfe und noch nicht abgesendete Texte anderer Kanäle bleiben erhalten.
- `src/TeamNotifications.jsx`: Der bisherige Vertrag `onTarget → Commitfunktion` bleibt bestehen. Eine Commitfunktion kann optional `commit.isCurrent()` anbieten. Die Glocke prüft diesen Guard direkt vor und nach der Lesemarkierung; bei einem veralteten Kontext wird der Kanal nicht geöffnet und die Glocke nicht still geschlossen. Ein ausdrückliches `false` beim Commit gilt ebenfalls als verweigerte Navigation. Bestehende Commitfunktionen ohne Guard und ohne Rückgabewert funktionieren unverändert.

## Tests und Nachweise

Die Fixtures erfassen sämtliche Requests an den simulierten Dienst, auch an den gemeinsamen Basismock weitergereichte Requests. Jeder neue Test hängt sein vollständiges Requestprotokoll als `chat-service-requests` an. Alle positiven und negativen Zielfälle prüfen, dass weder `send_team_chat` noch `admin_chat_channel` aufgerufen werden.

Neue Fälle in `tests/chat-notification.spec.js`:

- genaue Zielprüfung vor der Markierung; fehlender Kanal und spätere erfolgreiche Wiederholung;
- wiederholtes A → B → A mit erhaltenen Entwürfen in A und B, einschließlich normaler Aktualisierung nach manueller Kanalwahl;
- fehlende Freigabe, echtes simuliertes Netzwerkversagen, Serverfehler und fehlgeschlagene Lesemarkierung; Fehler bleibt offen, Rückkehr zum Ziel nach bewusstem Retry;
- frisch zugänglicher Kanal bei altem Inboxstand sowie Abbruch einer älteren ausstehenden Inboxantwort; vollständiger Listenwechsel von B zu A ohne verlorenen Fokus oder Entwurf;
- ein einmal angewandter Fokus wählt einen später entzogenen Kanal nicht erneut aus;
- Scope- und Kontowechsel während Kanalprüfung und während Lesemarkierung; direkter Kanalentzug zwischen beiden Abfragen mit realistischer null/void-Antwort ohne aktualisierte Zeile und anschließender erfolgreicher Wiederholung;
- nach dem Checkpoint gestartete Inboxantworten vor und nach dem Preflight: fehlendes Ziel blockiert, neue Titel/Zähler bleiben erhalten, noch ausstehende neue Abfragen laufen weiter;
- ausdrücklicher neuerer 42501-Sperrbefund und bloßer neuerer Netzfehler werden unterschieden; fehlende Erweiterung erklärt 007 mit Retry;
- erfolgreicher serverseitiger Lesestand bei anschließend verweigertem UI-Commit wird ausdrücklich als erhalten getestet;
- bestehender lesender Adminzugriff auf archivierte Kanäle, gesperrtes Senden im Archiv und kein Archivzugriff für Mitarbeiter;
- synthetische Mobilansicht mit 390 × 844 Pixeln und Öffnen per Tastatur.

Ausgeführte Befehle und Ergebnisse:

```sh
npx playwright test tests/chat-notification.spec.js --reporter=line
```

Ausgangsstand: **2 erwartete Fehler**. Der erste Entwicklungsstand bestand mit 20 Fällen, wurde aber durch die unabhängige Quellprüfung wegen eines konkreten Cache-Rennens zurückgewiesen. Die korrigierte Fixture weist den SQL010-Fall nun als erfolgreiche `null`-Antwort **ohne** geänderten Lesestand aus; die frühere künstliche 42501-Antwort für diesen Kanalentzug war kein Nachweis des tatsächlichen SQL-Verhaltens. Der leere Markierungs-No-op mit neuerem Inboxentzug und der falsche 010-Hinweis wurden vor der Korrektur erneut als zwei erwartete Fehler reproduziert: `/tmp/teamhub-1w-review-baseline.log`.

Der korrigierte gezielte Lauf bestand mit **27 Browserfällen (34,7 Sekunden)**. Log: `/tmp/teamhub-1w-targeted-review.log`. Die JSON-Berichte enthalten alle Requests, Abbrüche und das simulierte Markierungsergebnis; `updated:false` bei `status:200, body:null` ist ausdrücklich geprüft. Die Berichte und das Mobilbild wurden unter `/tmp/teamhub-1w-evidence/review-final-chat-tests` gesichert.

```sh
npx playwright test tests/communication.spec.js tests/schedule.spec.js tests/notification-targets.spec.js tests/calendar-notification.spec.js tests/feedback-notification.spec.js tests/onboarding-notification.spec.js --reporter=line
```

Nach den 27 Chatfällen bestanden **68 bestehende Browserfälle (1,4 Minuten)** und anschließend **`npm run build` (4,01 Sekunden)**; die Reihen liefen nacheinander. `git diff --check` bestand ebenfalls. Logs: `/tmp/teamhub-1w-regression-review.log` und `/tmp/teamhub-1w-build-review.log`. Die 27 Requestberichte enthalten 599 simulierte API-Requests und keine `send_team_chat`-/`admin_chat_channel`-Aufrufe. Keine vollständige 450+-Browserreihe durch diesen Entwicklungsauftrag. Die vier Anwendungssourcen waren vor und nach beiden Browserreihen sowie dem Build hashgleich; Prüfsummen: `/tmp/teamhub-1w-sourcefreeze-review.sha256`. Das ist eine Entwicklungsprüfung, keine unabhängige QA-Abnahme. Der Build lief ohne private Backendkonfiguration und bestätigt keinen gehosteten Zugriff.

### Unabhängige Vollabnahme

Der eingefrorene Stand `/tmp/teamhub-paket1w-final-bv12htg7` bestand anschließend unabhängig vom Implementierungs-Agenten:

- **478 Browserfälle (8,9 Minuten)**, ohne Fehler, übersprungene Fälle oder Wiederholungen;
- **249 Datenbank-/Modelltests**, **13 Zugriffsdiensttests** und **9 Tests mit simuliertem KI-Dienst**;
- Build mit synthetischer Backendkonfiguration und Test des kompilierten Produktionspakets; sämtliche Netzwerkanfragen im Produktionstest waren simuliert;
- **199 unveränderte Quell-/Test-/Konfigurationsdateien** vor und nach der Abnahme, jeweils auch gegen den Hauptcheckout geprüft;
- 17 gültige relative Dokumentationslinks sowie visuelle Prüfung der synthetischen Mobilansicht: Schwarz-Gold, richtiger Kanal, sichtbarer Tastaturfokus, kein horizontaler Überlauf.

Belege: `/tmp/teamhub-1w-qa-{browser,db,access,assistant,build,production}.log`, Manifest `/tmp/teamhub-1w-manifest.json`, Mobilbild im QA-Stand unter `test-results/chat-notification-mobile.png`. Diese lokalen Prüfartefakte sind keine Unternehmensdaten und werden nicht als dauerhafte gehostete Betriebsnachweise ausgegeben. Die Veröffentlichung bleibt zusätzlich an denselben vollständigen Testlauf für den exakten Commit und den erfolgreichen Pages-Deploy gebunden.

## Grenzen

Die Zielprüfung und die Lesemarkierung sind zwei getrennte Serveraufrufe. SQL010 gibt auch dann null/void zurück, wenn wegen einer unsichtbaren Quelle keine Zeile geändert wird; eine erfolgreiche RPC-Antwort ist deshalb kein Beleg für einen geänderten Lesestand. Ein inzwischen erkannter neuerer Inboxentzug blockiert die Öffnung auch bei dieser leeren Antwort. Ein schon tatsächlich gespeicherter Lesestand wird bei einem späteren Kontextverlust nicht rückgängig gemacht. Der folgende veraltete UI-Commit wird verweigert. Ein atomarer Widerruf wäre ein anderes Datenbankpaket; dieser Patch behauptet ihn nicht.

`team_chat_inbox()` liefert unter `chat_visible()` alle aktuell zulässigen Kanäle, einschließlich archivierter Kanäle für Admin. Das Paket erweitert diese Freigaben nicht. Es öffnet den Kanal; eine genaue Sprungposition zu einer alten Nachrichten-ID ist kein neues Feature dieses Pakets.

Alle Backend-, Konto- und Rollenwechselantworten sind simuliert. Der Mobiltest ist keine Abnahme auf einem echten iPhone oder Androidgerät. Gehostete SQL-Funktionskörper und echte Studiozugriffsgrenzen bleiben gesondert abzunehmen. Keine echten Nachrichten, Administrationsänderungen, neuen SQL-Funktionen oder KI-Aktivierung vorgenommen.

## Nachtrag zur Veröffentlichung

Der exakte Commit `07243b6cc683d8312391fbb90e4f4c6bf6b98277` wurde am 30.11.2026 erfolgreich auf GitHub Pages bereitgestellt. [Workflow 46431292353](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46431292353): **478 Browserfälle (9,7 Minuten)** und Produktionstest bestanden; sämtliche Build- und Deployschritte erfolgreich, Bereitstellung abgeschlossen um 13:54:33 UTC. `main` wurde danach gegen diesen Commit abgeglichen. Alle 199 eingefrorenen Quell-/Test-/Konfigurationsdateien stimmen auch mit dem Commitinhalt überein. Dies bestätigt die Bereitstellung; echte gehostete Rollen-/Geräteabnahmen bleiben separat offen.

## Rückweg

Den begrenzten Frontendpatch in `TeamWorkspace.jsx`, `TeamChat.jsx`, `TeamNotifications.jsx` und `team-communication.js` zurücknehmen; die zusätzliche Testdatei und diese Paketdokumentation entsprechend zurücksetzen. Es wurden keine Daten verändert; keine SQL-Rückmigration und kein Restore nötig. Übernahme, unabhängige QA und Veröffentlichung erfolgen getrennt durch den Lead.
