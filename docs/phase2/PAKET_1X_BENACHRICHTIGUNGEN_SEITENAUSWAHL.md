# Paket 1X – Gültige Seite nach veränderter Glocken-Inbox

Stand: 30.11.2026. **Nach unabhängiger Abnahme und Testpräzisierung als `9638999` erfolgreich veröffentlicht; siehe Veröffentlichungsnachtrag unten.** Die Entwicklung erfolgte ausschließlich in der isolierten Arbeitskopie `/tmp/teamhub-paket1x-dev-mf_uxwyu`, Branch `codex/1x-notification-pagination-20261130`, Basis `8f98d04`. Nach dem erfolgreichen 1W-Release übernahm der Lead die begrenzte Korrektur auf den bestätigten Stand `07243b6`.

## Ziel und reproduzierter Fehler

Wenn nach einer Aktualisierung weniger sichtbare Meldungen vorhanden sind, bleibt die Glocke auf der nächstliegenden noch gültigen Seite. Beispiel: 51 Meldungen, Seite 3, Offset 50 → nur noch 24 Meldungen → Seite 1 mit Offset 0 erneut laden. Bei 101 → 76 Meldungen auf Seite 5 wird Seite 4 mit Offset 75 geladen, nicht pauschal Seite 1. Wachstum lässt eine weiterhin gültige Seite bestehen.

Ein neuer Browserfall auf unveränderten Anwendungssourcen aus `8f98d04` scheiterte genau am bestätigten P2: Nach 51 → 24 blieb „Seite 3 von 1“ sichtbar, während die Ergebnisliste leer war. Baseline: `/tmp/teamhub-1x-baseline.log`; Screenshot und Requestprotokoll: `/tmp/teamhub-1x-evidence/baseline`.

## Änderung

Ausschließlich `src/TeamNotifications.jsx`, dort Ladezustand, Inboxantwort und Seitendarstellung:

- Jede Aktualisierung verwendet einen sichtbaren Ladezustand. Nach einer gültigen Antwort wird `max(0, ceil(total / 25) - 1)` als letzte zulässige Seite berechnet.
- Liegt die aktuelle Seite darüber, wird nur die Seitenauswahl begrenzt und die korrigierte Seite erneut abgefragt. Der außerhalb des Bereichs liegende Datensatz wird nicht als fertiges Ergebnis gespeichert. Bis die zweite Antwort eintrifft, bleiben Liste und Seitennummer im Ladezustand.
- Eine weiterhin gültige Seite bleibt unverändert. Eine echte leere Inbox zeigt „Seite 1 von 1“, null Meldungen und gesperrte Vor-/Zurückaktionen.
- APIfehler und inkonsistente Antworten haben einen eigenen Ladefehlerzustand mit „Aktualisieren“ als Wiederholungsaktion. Sie zeigen weder eine erfolgreiche leere Inbox noch alte Zeilen als frisch geladen. Bei Transportfehlern, HTTP 503 und ungültigen Antworten bleibt der zuletzt bestätigte Glockenzähler erhalten, statt einen unbelegten Nullstand zu melden. Ein ausdrücklicher 42501-Berechtigungsverlust löscht dagegen sofort die bestätigte Inbox einschließlich Zähler; er wird weiterhin als Fehler mit gesperrter Liste angezeigt, nicht als erfolgreiche leere Inbox. Die Listen- und Markierungsaktionen sind bei einem Ladefehler gesperrt.
- Bestehende Abbruch-/Aktivitätsprüfungen verhindern weiterhin, dass eine verspätete Antwort einer vorherigen Seitenauswahl die aktuelle ersetzt.

Keine neue API, SQL-Datei oder Datenbankausführung. Nachrichtenhistorie, Zielnavigation und Markierungshandler bleiben bestehen. Der gesamte `mark()`-Funktionskörper wurde gegenüber dem Ausgangsstand bytegleich per SHA256 geprüft; Nachweis: `/tmp/teamhub-1x-mark-handler-before.sha256`. Das ist für die spätere Zusammenführung wichtig: Paket 1W kann einen neueren Markierungshandler enthalten, der beim Übernehmen von 1X erhalten bleiben muss.

### Zusammenführung auf den veröffentlichten Stand

Paket 1W wurde als `07243b6cc683d8312391fbb90e4f4c6bf6b98277` erfolgreich bereitgestellt; [Workflow 46431292353](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46431292353) bestand mit 478 Browserfällen und dem Produktionstest. Der einfache 1X-Patch passt wegen des inzwischen verbesserten Markierungshandlers nicht unverändert darauf. Der Lead übernahm deshalb den Lade-/Darstellungsteil und bewahrte den vollständigen neueren `mark()`-Funktionskörper aus 1W bytegleich. Alle anderen Teile der zusammengeführten Datei entsprechen dem geprüften 1X-Entwicklungsstand. Die zusätzliche Testdatei wurde unverändert übernommen. Nachweis: `/tmp/teamhub-1x-integration-proof.json`. Erst dieser gemeinsame Stand wird vollständig unabhängig getestet; die ursprünglichen Entwicklerläufe allein geben ihn nicht frei.

## Minimale Antwortprüfung

Die vorhandene Funktion [team_notification_inbox in SQL 010](../../backend/supabase/010_calendar_tasks_notifications.sql) liefert `items`, `total` und `unread`. Beide Zähler verwenden denselben sichtbaren Bestand; `unread` ist davon eine Teilmenge. `items` verwendet dieselbe Sichtbarkeit mit `LIMIT p_size OFFSET p_offset`.

Vor Seitenrechnung und Darstellung werden deshalb nur die dafür nötigen Grenzen geprüft:

- `items` ist ein Array; `total` und `unread` sind sichere nichtnegative Ganzzahlen, `unread <= total`.
- Auf einer gültigen Seite entspricht die Elementzahl `min(25, total - offset)`. Ein leerer Datensatz bei positivem verbleibendem Bestand gilt als inkonsistente Antwort.
- Ein dargestelltes Element ist ein Objekt mit einer positiven sicheren numerischen Meldungs-ID, wie sie das bestehende `bigint generated always as identity`-Feld liefert. Eine vollständige neue Inhaltsvalidierung anderer Module wird nicht eingeführt.

Ungültige Antworten führen zu einem verständlichen Fehler und bewusstem Retry. Sie berechnen weder eine NaN-Seite noch starten sie automatische Folgeabfragen. Bei einer gültigen, inzwischen außerhalb des Bereichs liegenden Seite wird stattdessen genau der korrigierte Offset angefordert.

## Prüfungen

Alle Entwickler-Browserläufe dieses Pakets verwendeten ausschließlich die vorgegebene temporäre Konfiguration `/tmp/teamhub-1x-playwright.config.mjs`, den bestehenden Projektbrowsermodus und den eigenen Vite-Port **5175**. Die Konfiguration ist kein Bestandteil des Git-Diffs oder der Übergabe. Die Entwicklerläufe starteten oder stoppten weder Port 5173 noch fremde Server. Die spätere unabhängige Gesamtabnahme nutzt dagegen den eingefrorenen gemeinsamen Stand und die reguläre Testkonfiguration auf Port 5173.

```sh
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-1x-playwright.config.mjs tests/notification-pagination.spec.js --reporter=line
```

**24 gezielte Browserfälle bestanden (28,5 Sekunden):** 51 → 24, 101 → 76, Grenzen 25/50, Schrumpfen auf null, anfänglich null, Wachstum ohne Sprung, manuelle und periodische Aktualisierung, verzögerter Korrekturoffset ohne kurzzeitige falsche Leer-/Seitenanzeige, APIfehler und Retry auch am Korrekturoffset, zehn ungültige Antwortvarianten, bestätigter 42501-Zugangsverlust mit Zählerlöschung und Retry, ein verspäteter alter Offset0-Fetch nach einem neueren Fokusreload trotz absichtlich ignoriertem Transportabbruch sowie eine synthetische Mobilansicht bei 390 × 844 Pixeln. Jeder Fall erfasst alle Requests an den simulierten Dienst und prüft ausdrücklich, dass keine Markierungs- oder Mutationsaufrufe stattfinden. Log: `/tmp/teamhub-1x-targeted-final.log`; JSON-Nachweise und Mobilbild: `/tmp/teamhub-1x-evidence/targeted-final`.

```sh
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-1x-playwright.config.mjs tests/communication.spec.js tests/schedule.spec.js tests/notification-targets.spec.js tests/calendar-notification.spec.js tests/feedback-notification.spec.js tests/onboarding-notification.spec.js --reporter=line
```

Auf dem endgültigen Stand mit 42501-Korrektur und verspätetem-Fetch-Fall bestanden anschließend **68 bestehende Browserfälle (1,5 Minuten)** und danach **`npm run build` (3,90 Sekunden)**. Die Läufe erfolgten nacheinander. `git diff --check` bestand ebenfalls. Logs: `/tmp/teamhub-1x-regression-final.log` und `/tmp/teamhub-1x-build.log`. Die 24 gezielten Requestprotokolle umfassen 392 simulierte API-Requests, null Markierungsaufrufe und null Mutationen. Keine vollständige Gesamtsuite dieses Entwicklungsauftrags. Der Anwendungscode war vor und nach sämtlichen finalen Läufen hashgleich; Prüfsumme: `/tmp/teamhub-1x-sourcefreeze.sha256`. Dies ist eine Entwicklungsprüfung; die unabhängige Abnahme des endgültigen Stands bleibt getrennt.

### Unabhängige Vollabnahme des gemeinsamen Stands

Der eingefrorene gemeinsame Stand `/tmp/teamhub-paket1x-final-gd8g8lyn` bestand unabhängig vom Implementierungs-Agenten:

- **502 Browserfälle (10,5 Minuten)**, ohne Fehler, übersprungene Fälle oder Wiederholungen;
- **249 Datenbank-/Modelltests**, **13 Zugriffsdiensttests** und **9 Tests mit simuliertem KI-Dienst**;
- Build mit synthetischer Backendkonfiguration und Test des kompilierten Produktionspakets; sämtliche Netzwerkanfragen im Produktionstest waren simuliert;
- **200 unveränderte Quell-/Test-/Konfigurationsdateien** vor und nach der Abnahme, jeweils auch gegen den Hauptcheckout geprüft; der 1W-Markierungshandler blieb bytegleich;
- 11 gültige relative Dokumentationslinks und visuelle Mobilprüfung: Schwarz-Gold, 24 Meldungen auf Seite 1 von 1, gesperrte Seitenaktionen, erreichbarer Schließen-Button und kein horizontaler Überlauf.

Belege: `/tmp/teamhub-1x-qa-{build,browser,db,access,assistant,production}.log`, Manifest `/tmp/teamhub-1x-manifest.json`, Mobilbild im QA-Stand unter `test-results/notification-pagination-mobile.png`. Das sind lokale synthetische Prüfartefakte, keine gehostete Betriebsabnahme. Die Veröffentlichung bleibt an den vollständigen Testlauf für den exakten neuen Commit und einen erfolgreichen Pages-Deploy gebunden.

### Erster CI-Lauf gestoppt und Testbarrieren präzisiert

Der erste Commit `ff360e20b16a9b89739a87dbacc46204635523bd` wurde durch [Workflow 46436472057](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46436472057) **nicht veröffentlicht**: 500 Browserfälle bestanden, zwei bestehende Chatfälle schlugen fehl. Es gab keinen Pages-Deploy dieses Commits. Die vorherige lokale unabhängige 502-Abnahme wird dadurch nicht als erfolgreicher CI-Nachweis ausgegeben.

Die unveränderte Anwendung wurde mit den beiden betroffenen Fällen je zehnmal geprüft: 19 von 20 Prüfungen bestanden; der Fall „neuerer Inboxentzug vor verzögertem Preflight“ scheiterte einmal erneut. Seine Fixture erhöhte `lookupCompleted` bereits vor Zustellung und Anwendung der Antwort im Browser. Das Freigeben der älteren Antwort nach diesem Serverzähler belegte deshalb noch keinen im Browser beobachteten Entzug. Die beiden davon betroffenen Entzugfälle warten jetzt auf das sichtbare Verschwinden eines zuvor sichtbaren Ungelesen-Status, bevor sie die alte Antwort freigeben. Alle ursprünglichen Ergebnisprüfungen bleiben erhalten.

Der zweite CI-Fehler betraf den B-Entwurf. Er wurde in den zehn unveränderten lokalen Wiederholungen nicht reproduziert; seine konkrete Ursache bleibt unbewiesen. Der Test wartet jetzt auf einen eindeutigen frisch geladenen B-Verlauf und bestätigt die Eingabe ausdrücklich vor der Navigation. Die Prüfung des erhaltenen Entwurfs nach A → B bleibt unverändert. Dies ist eine präzisierte Testvoraussetzung, kein behaupteter Produktfix und keine pauschale Flake-Einstufung.

Die drei präzisierten Fälle bestanden anschließend **30 Wiederholungen (46,6 Sekunden)**. Nur `tests/chat-notification.spec.js` änderte sich gegenüber der vollständigen lokalen 502-Abnahme; alle 199 anderen Coredateien einschließlich sämtlicher Anwendungssourcen sind hashgleich. Der neue eingefrorene Stand `/tmp/teamhub-paket1x-ci-sync-final-mk6u71zy` bestand zusätzlich unabhängig **alle 27 Chat- und 24 Paginationfälle (51 Fälle, 1,0 Minute)** ohne Fehler, ausgelassene Fälle oder Wiederholungen. Alle 200 Hashes des neuen Stands blieben vor und nach dieser Prüfung in Hauptcheckout und Snapshot identisch. Die exakte Commit-CI muss danach erneut alle 502 Fälle vor einer Bereitstellung bestehen; keine Wiederholung fehlgeschlagener Fälle wird ausgeblendet und kein Test übersprungen.

Belege: `/tmp/teamhub-1x-build-readable.txt`, `/tmp/teamhub-1x-ci-repro.log`, `/tmp/teamhub-1x-ci-sync.log`, `/tmp/teamhub-1x-sync-qa-browser.log`, `/tmp/teamhub-1x-sync-manifest.json`. Dies sind lokale Prüfartefakte ohne Unternehmensdaten.

### Erfolgreiche Veröffentlichung nach vollständiger erneuter CI

Der korrigierte Teststand wurde als `9638999968023b0be16869833719e7737fcf6aec` erfolgreich veröffentlicht. [Workflow 46512885845](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46512885845) bestand erneut mit **allen 502 Browserfällen (8,4 Minuten)**, Datenbank-/Dienstprüfungen und Produktionstest. Sämtliche Build- und Deployschritte waren erfolgreich; Pages-Bereitstellung am 30.11.2026 um 21:14:32 UTC abgeschlossen. `main` wurde danach gegen diesen Commit abgeglichen; alle 200 finalen Coredateien stimmen auch mit dem Commitinhalt überein. Der zuvor gestoppte Lauf bleibt gesondert dokumentiert. Das bestätigt die Bereitstellung, keine echte gehostete Rollen-/Geräteabnahme.

## Grenzen und Rückweg

Alle Backendantworten, Datenänderungen und Rollenbedingungen der Browserfälle sind simuliert. Der Mobilfall ersetzt keinen echten Gerätetest. Es wurde keine gehostete Inbox, SQL-Installation oder tatsächliche Studiozugriffstrennung geprüft. Keine echten Meldungen oder Nachrichten erzeugt und keine generative KI aktiviert.

Rückweg: ausschließlich die Änderungen an Lade-/Seitenauswahl und den zugehörigen Darstellungsbedingungen in `TeamNotifications.jsx` auf `07243b6` zurücknehmen; Testdatei und diese Paketdokumentation entsprechend zurücksetzen. Den neueren Markierungshandler aus 1W beibehalten. Keine SQL-Rückmigration und kein Datenrestore erforderlich.
