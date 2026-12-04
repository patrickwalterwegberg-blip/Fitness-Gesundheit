# Paket 2A – Neue Aufgabenentwürfe bei Verbindungsfehlern

Stand: 02.12.2026. Grundlage: `16a8df0719930803fbd58cf6b82a38c0f99a1acd`. Übernommen und unabhängig lokal vollständig abgenommen; Veröffentlichung benötigt noch den erfolgreichen Workflow des exakten neuen Commits. Design: `/tmp/teamhub-2a-design.md`, unabhängig geprüft und danach zur Implementierung freigegeben.

**Veröffentlichungsnachtrag, geprüft am 02.12.2026:** Commit `badf1b5118865ad727526c8d877ae5e41c693227` wurde am 02.12.2026 um 22:42:27 UTC erfolgreich bereitgestellt. [Workflow 46985518581](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46985518581) bestand mit allen **573 Browserfällen (11,4 Minuten)**, Datenbank-/Dienstprüfungen und Produktionstest. Buildjob `143838048326` und Deployjob `143845531004` gehören zum exakten Commit und sind vollständig erfolgreich. Die 209 Coredateien und sieben Dokumentationsdateien stimmen mit dem geprüften und veröffentlichten Inhalt überein. Die folgenden Vorveröffentlichungshinweise dokumentieren den damaligen Stand; kein erneuter Rollout erforderlich. Echte Rollen-/Geräte-/Postfach-/Backupabnahmen bleiben offen.

## Ziel und genaue Grenze

Ein echter Transport-/5xx-Fehler der Zugriffsprüfung soll einen zuvor unter bestätigter Freigabe eingegebenen **neuen, noch nie abgesendeten** Team-/privaten Aufgabenentwurf nicht still löschen. Die geschützte Oberfläche wird bei ungeklärtem Zugriff tatsächlich geschlossen. Nur die eingegebenen Felder bleiben im Speicher der geöffneten Sitzung. Du kannst sie nach ausdrücklicher erneuter Rechteprüfung wieder öffnen oder verwerfen; Abmelden bleibt möglich.

Kein Schutz für Bearbeitung bestehender Aufgaben, Kommentare, Chat-/Kursformulare oder lokale Videoclips; keine neue Offlinequeue, Browserpersistenz, Migration, API, Bibliothek, PWA oder Kamerafunktion. Reload, Browserabsturz und Prozessende verlieren den Arbeitsspeicher weiterhin. Die separate 1Y-Schutzfunktion für erfolglose Neuaufnahmen bleibt unverändert.

## Änderung

Drei Produktionsdateien:

- `src/TeamWorkspace.jsx`: Ein an Client/Backend und Benutzer gebundener neuer Aufgabenentwurf; neutrale Sperr-/Restoreansicht; neue Aufgabenfelder vollständig kontrolliert; frische Prüfqueries und Guards für Formular, Save, Detail- und Notificationcommits.
- `src/team-communication.js`: `useTeamScope` meldet typisierte echte Scopeantworten/Fehler und aktuelle Client-/Requestbindung. Effektive Rechte werden bei Fehlern nicht aus alten Antworten rekonstruiert. Unveränderte erfolgreiche Heartbeats behalten denselben semantischen Scope und dieselbe Formularinstanz.
- `src/task-draft.js`: Kleine Speicher-/Prüflogik für Draftfelder, effektive Auswahl, Fehlerarten, Requestreihenfolge und Autoritätsepoche. Kein Storagezugriff.

Ein globaler Overlay über weiter laufenden Modulen wird vermieden. Bei Sperre erhält die Shell kein wirksames Profil und der gesamte geschützte Hauptinhalt wird ersetzt: Headerglocke, Profil-/Layoutdialoge, Taskmodal und Chat sind wirklich unmounted. Darunter laufende Anfragen werden abgebrochen bzw. bei späterer Antwort verworfen. Ein gemeinsamer bereichsunabhängiger Guard vor/nach Notification-Lookup und als `commit.isCurrent()` schließt auch das kurze Zeitfenster vor Reacts Header-Unmount. Der vorhandene Chat-Inboxguard wird zusätzlich weiter ausgewertet.

## Zustände und Rechte

| Zustand | Verhalten |
| --- | --- |
| Initial unbekannt | Kein früherer Entwurf als Autorität; geschützte UI erst nach erforderlichen aktuellen Antworten |
| Bestätigt | Normale UI; neuer lokaler Slot mit allen effektiven Feldern |
| Transport/5xx nach bestätigtem Kontext | Geschützte UI geschlossen, noch nie abgesendeter Slot pausiert/verborgen, keine Autosaves oder Lesemarkierungen aus der Sperre |
| Expliziter Restore | Aktuelles Profil, echte Scopeantwort, Studios, aktive Personen und Memberships erneut lesen; alle Antworten prüfen, dann dieselbe Auswahl in neuer Formularinstanz öffnen |
| Ungültiges DTO/fehlende Funktion/404 | Keine Wiederherstellungsautorität für einen pausierten Entwurf; weiter gesperrt bzw. bewusst verwerfen |
| 401/403/42501, Inaktivität, echter Rollen-/Funktions-/Studioverlust oder ungültig gewordene Auswahl | Slot löschen und alten Kontext invalidieren; spätere Freigabe belebt ihn nicht wieder |
| Konto-/Backend-/Clientwechsel | Alten Slot synchron leeren, Anfragen/Callbacks invalidieren; kein Entwurf im Folgekonto/-Backend |

Die bislang unterstützte Version-7-/404-Legacyansicht bleibt **ohne Entwurf** nach erfolgreicher erneuter Prüfung zugänglich. Beim Wechsel von einem echten Scope in den 404-Fallback verliert auch die gecachte strikte Recoveryquelle synchron ihre Gültigkeit. Ein Legacy-/Default-Fallback darf nie einen strikten pausierten Entwurf wieder öffnen. Nach bewusstem Verwerfen ist eine normale Legacyrückkehr wieder möglich.

Ressourcenspezifische Aufgabenlisten-403/42501 sind bei unabhängig gültigem Profil/Scope keine pauschale Workspace-Sperre: betroffene Aufgaben-/Detaildaten werden geleert, alte Taskcommits invalidiert, lokaler Retry und neue ungesendete Formularfelder bleiben erhalten.

Bei echter gültiger positiver Scope-/Rechteänderung wird ein entzogener Slot dauerhaft gelöscht. Ohne verbleibenden Slot erfolgt eine vollständige neue automatische Leseprüfung; erst deren aktuelle erlaubte Antworten öffnen die verbleibenden Bereiche. Alte Glockendialoge dürfen dabei schließen; eine neue Glocke und ein frisch erlaubter Versuch müssen anschließend funktionieren. Bereits begonnene Servereffekte bleiben wahrheitsgemäß bestehen.

Requeststartnummern sind von der Autoritätsepoche getrennt. Identische 30-Sekunden-Heartbeats erhöhen keine Autoritätsepoche. Eine neuere erkannte Zugriffsverweigerung invalidiert ältere Restore-/Detail-/Notificationversuche sofort. Parallele Antworten werden einzeln beobachtet und gemeinsam ausgewertet: ein früherer 503 darf eine später eintreffende 401/42501-/Inaktivitätsantwort nicht verdecken. Eine Transportantwort ist keine neuere gültige Berechtigungsentscheidung, die eine überlappende explizite Verweigerung ignorierbar macht.

## Felder und bewusste Aktionen

Erhalten werden Titel, Beschreibung, Typ privat/Team, Studio, **effektiv ausgewählte Person**, Fälligkeitsdatum, Priorität, Wiederholung und der rohe Intervallwert. Auch leere/intermediär ungültige Benutzereingaben bleiben erhalten; native Validierung bleibt aktiv. Vor Restore wird die ursprüngliche Person im ursprünglichen Studio frisch geprüft. Fehlende Auswahl führt nicht zum ersten anderen Studio/Mitarbeiter.

Der pausierte Slot sperrt normale geschützte Navigation, bis du „Freigaben prüfen und Entwurf wieder öffnen“ oder „Entwurf verwerfen“ wählst. Es gibt nur einen Slot; ein zweites Formular überschreibt ihn nicht. Aktives bewusstes X/Escape oder Bereichsnavigation beendet ihn wie bisher. Hintergrundrefresh öffnet keinen Entwurf automatisch. Jeder neue Formular-/Restoreversuch hat eine eigene Identität; verspätete alte Handler können neue Felder nicht überschreiben oder ein neues Formular schließen.

## Speicherbeginn und unklare Antworten

Direkt vor dem **ersten echten Insert** endet die Wiederherstellungsfähigkeit dieser Formularinstanz dauerhaft. Lokale/native Validierungsfehler ohne Write verbrauchen sie nicht. Neue Aufgaben haben keine Idempotenzkennung; daher kein automatisches Wiederangebot als neue Aufgabe und kein automatischer Insert-Retry nach unbekanntem Ergebnis.

Bei Transport-/5xx-Fehler nach begonnenem Insert bleibt im noch offenen Formular sichtbar: Die Aufgabe könnte bereits angelegt sein; prüfe vor erneutem Speichern die Aufgabenliste. Bei späterer Zugriffssperre wird ebenfalls auf den gestarteten Speichervorgang hingewiesen. Eine verspätete Saveantwort schließt nur ihre noch aktuelle Instanz. Bereits serverseitig erlaubte/gespeicherte Writes oder Lesemarkierungen lassen sich durch Abort/Guard nicht atomar zurücknehmen; dies wird nicht behauptet. RLS/Trigger bleiben die endgültige Schreibprüfung.

## Prüfung und Belege

Baseline am unveränderten veröffentlichten Appcode: **8 bestanden (19,8 s)**. Neue Team-/private Aufgaben verlieren dort ihre Felder bei Scope-Transport/503; reine Aufgabenlisten-503 erhalten das noch offene Formular. Ein lokaler Fakeaufnahme-Clip wurde vor dem Scopefehler bytegleich heruntergeladen, danach war seine Auswahl unmounted und die Blob-URL widerrufen. Dieser belegte Video-Folgeumfang wird nicht in 2A umgesetzt.

Abschließender Prüfstand:

| Prüfung | Ergebnis / Einordnung |
| --- | --- |
| Neue 2A-Akzeptanz | **49 bestanden (1,1 min)** auf dem endgültigen Source inklusive des zuletzt genehmigten Dispatchguards |
| Vollständige ausgewählte Bestandsrunde | Alle **219 ausgeführt**, ausdrücklich auch die vorher 148 nicht gelaufenen Fälle: 216 bestanden, 1 alter Onboarding-UI-Vertrag und 2 fest auf Port 5173 ausgelegte Login-Fixtures fehlgeschlagen |
| Überarbeitete Notificationverträge | Alle **56 Fälle** der drei Kalender-/Chat-/Onboardingspecs anschließend bestanden (1,3 min); alte Requestobjekte werden bis `requestfailed` bzw. `Response.finished()` und anschließender UI-Verarbeitung verfolgt, bevor 0 Zusatzmarkierungen und frischer erlaubter Folgeversuch geprüft werden |
| Zwei Login-Portfixtures | **2 bestanden (4,0 s)** in erlaubter temporärer Spiegelkopie, deren einziger Inhaltsunterschied `127.0.0.1:5173` → `127.0.0.1:5175` war; Originalspecs und produktive Authredirects unverändert |
| Produktionsbuild | Erfolgreich, danach Sourcehash vor/nach unverändert und `git diff --check` sauber |

Die 219er Runde und die 56/2-Nachprüfungen liefen vor dem letzten, einzeln genehmigten `authority.current(accessToken)`-Dispatchguard direkt nach `setProfile`. Dieser stoppt unnötige neue Reads eines bereits invalidierten Batches. Danach wurden vereinbarungsgemäß die 49 Akzeptanzfälle und der Build wiederholt, die komplette 219er Runde nicht. Keine Datenleck-/P1-Behauptung aus dieser zusätzlichen Grenze. Abschließende Befehle und Logs stehen im lokalen Handoff. Keine echte Kamera, Medien, Mitarbeiterinhalte, Nachrichten, Hosted-/SQL-Zugriffe oder Veröffentlichung.

Die neuen Browserfälle prüfen insbesondere:

- Team/private Felder und rohe Leereingaben, gleicher Formularnode nach identischem Heartbeat und anschließender echter Fehler/Restore;
- frische Auswahlprüfung, Inaktivität/Role-/Funktions-/Studio-/Person-/Membershipverlust, ungültige DTOs, Initialfehler, Legacygrenze;
- gemischte parallele 503-/401-/Inaktivitätsantworten und ältere erlaubte Bundles nach neuer angewandter Verweigerung;
- tatsächlichen Top-Layer-Unmount, Autolesenstopp nach sichtbarer Sperre und keine verspätete Notificationmarkierung;
- Konto-/Backendwechsel bei Restore, bewusstes Schließen/Verwerfen, erstes Insert und unklare Antwort, verspätete Saveantwort vs. neues Formular;
- mobile 360px-/Tastaturbedienung und keine neue Persistenz.

Die alte Baseline-Spec mit bewusst erwarteten Verlusten ist unter `/tmp/teamhub-2a-baseline.spec.js` gesichert und gehört nicht zum Umsetzungspatch. Temporäre lokale Playwrightkonfigurationen unter `/tmp` starten ausschließlich Port 5175 mit `reuseExistingServer:false`; sie sind kein Git-/Handoffbestandteil. Neue Testharnessdateien werden nur im lokalen Testentry importiert, nicht vom Produktionsentry. Die neue Spec verwendet die konfigurierte Playwright-`baseURL` und ist damit auch im regulären Port-5173-CI nutzbar. Die temporäre Passwort-Spiegelspec wurde nach ihrer Prüfung aus dem Testverzeichnis entfernt; ihr Diff/Beleg liegt nur unter `/tmp`.

## Unabhängige vollständige Abnahme

Die physische Prüfkopie `/tmp/teamhub-paket2a-final-gawwid_f` und der Hauptcheckout enthalten denselben finalen Stand. Der Implementierungs-Agent führte diese Gesamtabnahme nicht selbst durch.

Der erste vollständige Lauf führte alle 573 Fälle aus: 571 bestanden, zwei Tests scheiterten. Die gezielte DOM-/Accessibility-Probe belegte erhaltene Beschreibungswerte und vollständigen Fokuszyklus; der exakte implizite Labeltext enthielt durch die kontrollierte Textarea zusätzlich deren Inhalt. Der Test verwendet jetzt den unveränderten exakten zugänglichen Textboxnamen und prüft diesen zusätzlich. Der andere Altvertrag erwartete nach Learningentzug denselben Einladungsdialog. Der neue Test prüft stattdessen dessen tatsächliche Entfernung, die frisch erlaubte Mitarbeiterverwaltung und einen bewusst neu geöffneten Einladungsweg mit anfangs leeren Pflichtfeldern, ohne Einladung oder Onboardingauftrag zu senden. Beide vollständigen betroffenen Specs bestanden anschließend mit **14 Fällen (20,4 Sekunden)**. Es gab daraus keine Appänderung. Erstlauf, Fehlerbilder und Probeberichte bleiben getrennt erhalten.

Der danach erneut eingefrorene gemeinsame Stand bestand unabhängig:

- **573 Browserfälle (11,1 Minuten)**, jeder genau einmal, ohne Fehler, ausgelassene Fälle oder Wiederholungen;
- **249 Datenbank-/Modelltests**, **13 Zugriffsdiensttests** und **9 Mock-Assistenttests**, jeweils ohne Auslassungen;
- synthetischen Build (3,98 Sekunden) und Prüfung des kompilierten Produktionspakets; sämtliche Netzwerkanfragen im Produktionstest waren simuliert;
- **209 unveränderte Coredateien** vor/nach der Abnahme, jeweils auch gegen den Hauptcheckout geprüft. Gegenüber dem früheren 201er Manifest kommen sechs neue Source-/Testdateien sowie zwei zusätzlich erfasste unveränderte Basisdateien (`.gitignore`, `public/favicon.svg`) hinzu;
- vier unabhängige Gegenproben mit 132 synthetischen Requests, genau einem absichtlich modellierten Insert und leeren JavaScript-Fehlerlisten; keine sonstigen Mutationen. Die finalen 390-Pixel-Bilder zeigen Sperre und Wiederherstellung im Schwarz-Gold-Design ohne horizontalen Überlauf. Native Chromium-Datumdarstellung ist kein deutscher Geräte-/Locale-Nachweis.

Belege: `/tmp/teamhub-2a-final-independent-qa-proof.json`, `/tmp/teamhub-2a-qa-{build,browser,db,access,assistant,production}.log`, `/tmp/teamhub-2a-final-full-results`, `/tmp/teamhub-2a-manifest.json`. Erster Fehllauf: `/tmp/teamhub-2a-qa-browser-first-full.log`; reine Testkorrektur: `/tmp/teamhub-2a-test-sync.patch`. Der erfolgreiche endgültige Volllauf ersetzt diese Vorgeschichte nicht. Die Mitarbeiter-Kurzanleitung und das Admin-Handbuch gehören zum getrennt geprüften Dokumentationsumfang; sie sind keine Betriebszertifizierung. Die exakte Commit-CI samt Pages-Deploy bleibt vor Veröffentlichung erforderlich. Generative KI bleibt zurückgestellt.

## Rückweg und offene Betriebsabnahme

Gemeinsamer Revert der drei Frontenddateien und der zugehörigen Tests/Doku. Keine Datenmigration oder Bereinigung. Rollout/Rollback darf offene Sitzungen nicht ungefragt neu laden oder ausloggen. Keine Garantie über Reload/Browserabsturz. Echte Mobil-/Betriebsabnahme bleibt getrennt offen. Die ursprüngliche Entwicklungsübergabe enthielt keinen Commit, Push oder Deploy; der Lead veröffentlicht erst nach unabhängiger Abnahme und erfolgreichem exakten Commitworkflow.
