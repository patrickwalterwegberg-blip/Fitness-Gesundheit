# Paket 2C2 – Gerettete Aufnahme behalten und Membershipentzug endgültig behandeln

**Entwicklungsstand 07.12.2026:** Die beschriebenen lokalen Entwicklerprüfungen sind abgeschlossen. Basis ist exakt `c1ed5c57db45fcb886b7c7dd724811dc77135b11`. Eigenständige physische Kopie `/tmp/teamhub-paket2c2-dev-itp0tstq`, Branch `codex/2c2-video-slot-guards-20261207`, eigener Port5175. Keine Root-/QA-Änderung, Commits, Veröffentlichung, echten Medien oder gehosteten Schreibzugriffe durch diesen Auftrag. Unabhängige vollständige Abnahme und erfolgreiche CI/Pages des exakten späteren Commits sind Veröffentlichungsvoraussetzungen.

## Zwei konkrete Korrekturen

Die vom Lead unabhängig im Browser belegten Ausgangsfehler sind in `/tmp/teamhub-c1ed5c5-independent-review.md` beschrieben; Quellreview `/tmp/teamhub-2c-external-change-review.md` und Korrekturplan `/tmp/teamhub-2c2-fix-plan.md` ergänzen sie. Diese Baselines wurden hier nicht wiederholt.

1. Nach zuerst503 im Retry wurde eine später fertig gelesene gültige Membershipantwort ohne eigene Studiozuordnung wegen der inzwischen erhöhten Epoche ignoriert. Der pausierte Videoslot überlebte und konnte nach Regrant erneut angeboten werden. `src/task-draft.js` erkennt nun den Verlust der **eigenen** Membership für das konkrete Video-Studio vor der Epochengrenze. Der bestehende `deny('changed')`-Weg mit seiner `superseded`-/`confirmed`-Priorität bleibt maßgeblich. Eine ältere negative Antwort kann keine neuere bestätigte Allowantwort überschreiben. Fremde Membershipänderungen und Admin/nullstudio werden nicht als eigener Verlust gewertet.
2. Nach gültigem Retry konnte Aufnahme B den bereits geretteten Ready-Slot A ohne Entscheidung ersetzen. `src/TeamWorkspace.jsx` zeigt die Sicherungsentscheidung nun als eigenen Hauptinhaltszweig. Darunter erscheinen keine gewöhnlichen Module, Aufnahmeeditoren oder Aufgabendialoge. Der Header und die Bereichswahl bleiben nach frischem Allow verfügbar; der gewählte Bereich erscheint nach ausdrücklichem lokalem Verwerfen. Zusätzlich lehnt die Registrierung jeden bereits belegten Slot ab. Das bestehende objektgebundene Cleanup darf weiterhin nur seinen eigenen offenen Slot löschen.

Der Sicherungszweig setzt Client, bestätigte Session, aktives passendes Profil, abgeschlossene Authprüfung und normalen Passwortzustand voraus; das bestehende Zugriffsgate hat Vorrang. Eine bewusst aufgerufene Konto-Passwortanfrage bleibt im Zweig erreichbar. Der bisherige globale Fehleralert bleibt sichtbar, insbesondere bei fehlgeschlagener Abmeldung mit erhaltener Session. Download-/Benutzer-/Slotidentitäts-/Bundleguards wurden nicht abgeschwächt; `accessBlocked` wird durch eine Ready-Datei nicht künstlich erweitert.

Originaldateiname und ehrlicher Hinweis sind erst im erlaubten Sicherungszweig sichtbar: Die Gerätesicherung startet keinen Upload und bestätigt keinen früheren Uploadstand. Der Download ist wiederholbar; der Klick löscht den RAMslot nicht und behauptet keine dauerhaft bestätigte Dateispeicherung. **„Aufnahme verwerfen“ entfernt nur diese lokale Sicherungsmöglichkeit, keine Serverzeile.** Die Aktion ist auch im neutralen Pausengate verfügbar; dort bleibt der Zugriff anschließend ungeklärt/gesperrt. Video-Verwerfen löscht keinen Aufgabenentwurf. Bewusste Bereichsnavigation behält ihre vorhandene 2A-Semantik.

## Genaue Dateigrenze

Zwei Appdateien: `src/TeamWorkspace.jsx`, `src/task-draft.js`. Dazu zwei neue Tests und diese neue Paketdoku. Zusätzlich ausdrücklich genehmigt: `package.json` ergänzt **nur** `tests/video-recovery-authority.test.mjs` in der bestehenden expliziten `test:db`-Dateiliste. Keine Dependency-/Lockfileänderung. Die übrigen95 getrackten Dateien unter `src/` sind bytegleich zur Basis, darunter Capture, Recorder, 1Y-/2B-Identität, TUS, Academy und Library.

## Lokale Prüfungen und tatsächlicher Ablauf

```sh
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-2c2-playwright.config.mjs tests/video-recovery-guards.spec.js
node --test tests/video-recovery-authority.test.mjs
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-2c2-playwright.config.mjs tests/task-draft-recovery.spec.js tests/task-draft-independent.qa.spec.js tests/course-videos.spec.js tests/video-recording-recovery.spec.js tests/video-draft-switch.qa.spec.js tests/video-prepare-identity.spec.js tests/video-prepare-independent.qa.spec.js
npm run test:db
VITE_SUPABASE_URL=https://teamhub-test.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_2c2_synthetic npm run build
```

Die temporäre Konfiguration bleibt ausschließlich unter `/tmp`, verwendet5175, portable Test-`baseURL` und `reuseExistingServer:false`; sie gehört nicht zum Handoff. Keine vollständige605er-Entwicklerrunde.

**Neun unterschiedliche positive Browserfälle belegt:** A bleibt durch Bereichswahl und wiederholten Originalbyte-Download erhalten; erst ausdrückliches Verwerfen erlaubt den neuen Studioweg B. Eigener bestätigter Membershipverlust nach tatsächlich beendeter503 und danach beendeter Membership200=[] löscht A dauerhaft vor späterem Regrant. Fremde Membership-/Admin-Kontrollen, Pausenverwerfen, normale offene Studio-/Dateiwechsel, unabhängiger Aufgabenentwurf, Tastatur/390px und sichtbarer Logoutfehler sind geprüft. Alle neuen Fälle verwenden synthetische Recorder-/Dateibytes, erfassen Requests und blockieren unerwartete Medien-/Mutationsaufrufe; keine Authheader im Collector.

Der erste tatsächliche Browserlauf endete **7 grün/2 rot**; Log und Artefakte sind erhalten. Beide Fehler waren unzutreffende Testannahmen, keine anschließende Appkorrektur:

- Nach endgültigem Membership-Clear startet der bestehende Restbereichscheck automatisch erneut. Bei weiterhin503 wird der anfängliche „changed“-Text anschließend zum neutralen Gate. Der korrigierte Test prüft stattdessen den tatsächlich geleerten Slot, gesperrte Bereiche und späteren Regrant ohne Datei; die negative Download-/Wiederbelebungsprüfung bleibt erhalten.
- Das aktuelle Supabase-SDK entfernt bei Logout503 bewusst trotzdem die lokale Session. Für den verlangten Fehler **bei erhaltener Session** injiziert der einzelne Test zusätzlich einen synthetischen lokalen `Storage.removeItem`-Fehler am Testauthschlüssel. Danach bestätigt er sichtbare Navigation, aktiven Abmeldenbutton, dieselbe synthetische gespeicherte User-ID, sichtbaren Fehler und weiterhin erlaubten bytegleichen Download. Kein echter Storage-/Betriebsfehler wird daraus behauptet.

Nur die zwei korrigierten Fälle wurden erneut geprüft: **2 grün (5,8s)**. Der Logoutfall erhielt danach den ausdrücklichen Sessionnachweis und wurde allein nochmals geprüft: **1 grün (3,4s)**. Keine zusätzliche volle Neuner-Runde. Fünf neue Authority-Modellfälle bestanden separat; sie decken auch ältere negative vs. neuere bestätigte Allowantwort und einen unabhängigen Taskslot ab.

Danach bestanden **141 unveränderte einschlägige Browserregressionen (3,5min)**, der reguläre **`test:db`-Pfad mit254 Fällen (15,9s)** einschließlich der fünf neuen Modelle und der **Build samt Standaloneausgabe (3,88s)**. `git diff --check` ist grün; Appquellen blieben während sämtlicher Browserläufe unverändert. Vites vorhandener Größenhinweis ist keine neue Fehlerdiagnose.

Ein davor fehlgeschlagener reiner Vite-Werkzeugstart führte **keinen Browserfall** aus: die physische Nodekopie hatte interne `.bin`-Symlinks dereferenziert. Nur diese lokalen Links wurden wiederhergestellt, ohne Installation oder Produktänderung. Separater Beleg: `/tmp/teamhub-2c2-startup-note.txt`.

## Belege und Grenzen

Logs: `/tmp/teamhub-2c2-{targeted-first,targeted-corrected,logout-final,authority,regression,test-db,build}.log`. Einzelbelege unter `/tmp/teamhub-2c2-targeted-results`, `-targeted-corrected-results` und `-logout-final-results`. Sourcefreeze `/tmp/teamhub-2c2-test-freeze.sha256`, Abgrenzung `/tmp/teamhub-2c2-source-boundary.json`; finale sechs Dateihashes und Patch `/tmp/teamhub-2c2-handoff.sha256` / `/tmp/teamhub-2c2-handoff.patch`.

Dieses kleine Korrekturpaket löst nicht die separat benannten Busyeligibility-/Videodenial-/Einstiegsgrenzen der externen Recoveryfunktion. Es führt keinen allgemeinen Medienhalter, keinen Filepicker-Recoveryvertrag und keine Rettung aktiver Aufnahme/Retake/Teilchunks/Transfers ein. Keine Titel-/Editor-/Ticket-/Noncewiederherstellung, neue Persistenz, automatische Wiederholung oder Serverbereinigung. Echte Geräte/Codecs und gehostete Rollen bleiben gesonderte Abnahmen.

Rückweg: nur diesen Zweidateien-Apppatch samt Testskriptintegration, neuen Tests und Paketdoku zurücknehmen. Kein SQL-/Datenrollback. Historische Veröffentlichungsdokumentation anderer Pakete wurde durch diesen Auftrag nicht verändert.


## Vollständige lokale Abnahme, abgeschlossen am 23.12.2026

Der am 13.12. gestartete unabhängige Gesamtlauf war bei der Wiederaufnahme vollständig belegt: **621 von 621 eindeutigen Playwrightfällen bestanden (53,0 Minuten)**, jeder genau einmal, ohne Wiederholungen oder ausgelassene Fälle. Er wurde nicht neu gestartet. Die Suite enthält die sechs eigenen Browsergegenproben und einen ausdrücklich getrennten Autoritätsmodellfall; die Gesamtzahl wird deshalb nicht als Zahl ausschließlich echter UI-Abläufe ausgegeben. Alle Backend-, Storage- und Medienantworten waren synthetisch.

Die sieben vorbereitenden eigenen Fälle endeten zunächst mit sechs Erfolgen und einer falschen Erwartung an die mobile Navigation. Die erlaubte Aufgabenseite war nach Retry geöffnet, aber das mobile Menü geschlossen. Nur der Test öffnet nun ausdrücklich „Menü öffnen“; die endgültige Erwartung, dass die verworfene Aufnahme nicht zurückkehrt, blieb erhalten. Der einzelne korrigierte Fall bestand (12,4 Sekunden), anschließend die gesamte finale Suite. Erster Spec, 6/1-Log und Artefakte bleiben separat erhalten. Keine Appkorrektur wurde aus diesem Testadapterfehler abgeleitet.

Nach der Wiederaufnahme bestanden zusätzlich **254 Datenbank-/Modelltests (24,8 Sekunden)**, **13 Zugriffsdiensttests**, **neun ausschließlich gemockte Assistenttests** und der **kompilierte Produktionstest**. Der vor dem Browserlauf erstellte synthetische Build einschließlich Standaloneausgabe war bereits erfolgreich (19,16 Sekunden). Der erste Produktionsprüfaufruf verwendete eine andere Testadresse als das vorhandene Artefakt und stoppte vor dem Browserstart an der Konfigurationsprüfung. Mit der tatsächlich eingebetteten synthetischen Adresse `https://teamhub-ci.supabase.co` bestand die Prüfung; keine Sourceänderung oder erneuter Build war erforderlich. Der erste Konfigurationsversuch ist getrennt archiviert.

Alle **215 Coredateien** sind nach sämtlichen Prüfungen in Hauptcheckout und unabhängiger physischer Kopie hashgleich zum eingefrorenen Manifest. Der Lead hat die finalen 390-Pixel-Bilder der lesbaren Sicherungsentscheidung und des neutralen Gates nach lokalem Verwerfen geprüft: keine Überlagerung und kein horizontaler Überlauf. Keine echte Kamera-, Codec-, iPhone-/Android-, Hostedrollen-, Postfach- oder Backupabnahme folgt daraus. Der generative Modellbetrieb bleibt zurückgestellt.

Belege: `/tmp/teamhub-2c2-qa-{browser,build,db,access,assistant,production}.log`, `/tmp/teamhub-2c2-final-full-results`, `/tmp/teamhub-2c2-manifest.json`. Die restlichen Checks wurden nach Unterbrechung des ursprünglichen QA-Agenten vom Lead auf derselben unveränderten unabhängigen Kopie beendet. Vor Veröffentlichung bleiben die erfolgreiche CI und der tatsächliche Pages-Deploy des exakten neuen Commits verbindlich; dieser datierte lokale Nachtrag behauptet sie nicht vorab.
