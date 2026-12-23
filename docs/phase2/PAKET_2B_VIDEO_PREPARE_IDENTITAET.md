# Paket 2B – Retryidentität eines neuen Videovorhabens

Stand: **04.12.2026 · Übernommen und unabhängig lokal vollständig abgenommen; exakte Commit-CI und Pages-Bereitstellung stehen noch aus.** Basis ist exakt `badf1b5118865ad727526c8d877ae5e41c693227`. Die Entwicklungsarbeit erfolgte in der eigenen physischen Kopie `/tmp/teamhub-paket2b-design-zaQv906D`, Branch `codex/2b-video-prepare-identity-design-20261202`, lokaler Port 5175. Die ursprüngliche Entwicklerübergabe enthielt keine Commits, Veröffentlichung, echten Medien oder gehosteten Schreibzugriffe.

Der am 02.12. genehmigte Plan `/tmp/teamhub-2b-design.md` bleibt historisch unverändert (SHA256 `a4268fd0a4faa16ba9ea90504793c0aa4511b88bf10fd06d01fb51e67ccdab78`). Grundlage ist der bestätigte elf Fälle umfassende Noncebericht `/tmp/teamhub-video-nonce-review.md` (SHA256 `3e77b40dafa3b4691cfec37fd8140ee1256a75280a8ddbebae680ad12e971006`). Dieser belegte Prepare-/Identitätsverhalten bei absichtlich blockiertem TUS, keinen abgeschlossenen Upload. 2B ergänzt den positiven Nachweis bis zur bestätigten Readyansicht.

## Problem und bestätigte Regel

Nach serverseitig abgeschlossenem Prepare mit verlorener Antwort kennt der Browser noch kein Ticket. SQL011 bindet die Nonce bereits an Eigentümer und exakt Titel, Studio, Dateiname, MIME und Größe. Eine anschließend gültige neue Browseraufnahme oder Änderung von Titel/Studio konnte dieselbe Nonce mit anderem Tupel senden und wurde als „Video retry changed“ abgelehnt. Das ist ein begrenzter Folgefix, kein behaupteter P1 oder alter 1Y-Vertragsbruch.

Die bestätigte Regel vor bekanntem Ticket lautet: **gleiches Fileobjekt und gleiches tatsächlich gesendetes normalisiertes Fünfertupel bleiben derselbe Versuch; ein anderes Fileobjekt oder Tupel ist ein neues explizites Vorhaben und erhält eine neue Nonce.** Frühere Serverzeilen werden weder umgeschrieben noch automatisch entfernt.

## Genau eine Produktionsdatei

`src/CourseVideoCapture.jsx`, 16 hinzugefügte und fünf ersetzte Zeilen:

- Instanzlokale `WeakMap<File, Symbol>` vergibt kleine Dateitoken. Die letzte Versuchsref hält nur Token, Tupel und Nonce; keine weitere starke File-/Blobref und kein Verlauf oder neuer Browserstorage.
- Im bisherigen `!ticket.current`-Zweig entstehen die fünf Metadatenwerte einmal synchron. Derselbe Snapshot wird verglichen, gebunden und mit der gewählten Nonce vor dem Prepare-Await gesendet. Eine verlorene Antwort erhält diese Bindung.
- Wenn die aktuelle Nonce bereits durch bewusste Dateiwahl oder Auswahlverwerfen gewechselt wurde, bleibt diese neue Nonce erhalten. Kein unnötiges zweites Rotieren und kein Zurücksetzen auf eine alte Bindung.
- Titel ist `title.trim()`, Studio `site || null`; die übrigen Werte kommen exakt aus `file.name`, `videoMime(file)` und `file.size`.
- Kein Reset bei Recordingstart mit vorübergehendem `setFile(null)`, leerer/fehlerhafter/verworfener Neuaufnahme oder Permission-/Startfehler. [1Y](PAKET_1Y_VIDEO_NEUAUFNAHME_SCHUTZ.md) kann das identische Original samt Titel/Studio wiederherstellen und unverändert retryen.
- Bindungsrefs werden bei bestätigtem Uploadabschluss, bewusster Auswahlverwerfung, bestätigter Entfernung eines bekannten Tickets sowie Unmount freigegeben. Eine abgebrochene Wechselentscheidung löscht sie nicht.

Bekanntes Ticket überspringt den neuen Bindungszweig vollständig. Same-file-Prüfung, gesperrte Ticketmetadaten, Recorder-/Instanz-/Generationguards, TUS-/Finishpfad, Bibliotheksregeln und 2A bleiben erhalten. Keine Änderung an SQL/API, Dependencies, Persistenz oder anderen Appdateien.

Undo von Titel/Studio **ohne zwischenzeitlichen Prepare** verwendet weiterhin die ursprüngliche Identität. Nach einem tatsächlich gesendeten anderen Vorhaben ist späteres Zurückändern ein weiteres neues Vorhaben gegenüber der letzten Bindung; frühere Zeilen werden nicht wiederbelebt.

## Prüfmodell und Beobachtungen

Neue portable Spec `tests/video-prepare-identity.spec.js` mit separatem `tests/video-prepare-fixture.js`. Die lokale Origin stammt aus `test.info().project.use.baseURL`; Port 5175 ist nur in der temporären, nicht mitgelieferten Entwicklerkonfiguration festgelegt. Alle externen Requests und WebSockets werden abgefangen. Keine Authheader werden protokolliert: TUS-Logs enthalten nur freigegebene Transportheader, Länge und SHA256; RPC-Logs synthetische Metadaten.

Die Preparefixture bildet [SQL011](../../backend/supabase/011_course_videos.sql):118–144 für den positiven administrativen Testkontext nach: gültige Argumente/Studios, exakter Eigentümer-/Tupelvergleich, Deletingregel, Zehnerlimit und unveränderlicher Objectpath. Sie legt die Zeile vor dem bewusst verlorenen Ergebnis an. Die Tests warten das tatsächliche Browser-`requestfailed` und den sichtbaren Fehlerzustand ab. Es ist kein allgemeiner Nachweis gehosteter RLS oder paralleler PostgreSQL-Sperren.

Der bestehende **echte `tus-js-client`** überträgt synthetische Bytes per vollständig gemockten XHR-POST/PATCH/HEAD. Kein UploadClass-Erfolgsstub. Die Fixture prüft Bucket, Objectpath, MIME, deklarierte Größe, Offset und tatsächlich empfangene Bytes. `x-upsert:false` darf bestätigte Objekte nicht überschreiben; POST auf ein vorhandenes Objekt wird verweigert, jeder abgeschlossene Objectpath verlangt genau einen POST. Finish erlaubt Ready nur bei vollständig vorhandenem Objekt mit passender Größe und MIME; sonst 23514 wie SQL011. Erfolg erfordert außerdem tatsächliche erfolgreiche Finishantwort und sichtbare gespeicherte Ansicht.

**26 gezielte Fälle grün (46,7 Sekunden):**

- geänderte gültige Aufnahme, Titel oder Studio erzeugen neue Identität und richtige Bytes; die alte Zeile bleibt unverändert;
- unverändertes Original und mehrfach verlorene Antworten bleiben eine Zeile; auch nach einmaligem Vorhabenswechsel bleibt dessen erneuter Retry stabil;
- Undo vor/nach zwischenzeitlichem Prepare sowie normalisierte Titel-Leerzeichen;
- verschiedene Recorder-Files bei exakt gleichem sichtbarem Tupel und verschiedene bewusst gewählte Files mit gleichem Namen/MIME/Größe/LastModified;
- Restore nach leer/error/discard, ungültigem MIME/Größe sowie Permission-/Startfehler, jeweils mit heruntergeladenen Originalbytes, Dateiname, Titel, Studio und ursprünglicher Retryidentität;
- verspätete alte Recordercallbacks nach Restore und gültiger dritter Aufnahme, bewusste Verwerfung, abgebrochene Schließentscheidung und neue Capture nach Erfolg;
- echter großer Transfer über 6 MiB: ein POST, bewusst abgebrochener PATCH, HEAD/Offset und erfolgreicher PATCH beim Known-Ticket-Resume, keine zweite Preparezeile;
- Bibliotheks-Resume mit Ablehnung einer falschen Datei, unverändertem bekannten Ticket und erfolgreichem Finish ohne weiteren Prepare;
- React-Unmount im **selben Dokument**, programmatisch über den bestehenden 1Y-Aufgaben-Navigationsweg während gehaltener Prepareantwort (reine Lifecyclekontrolle, kein normaler Nutzernavigations- oder Scope-Gatetest): Dialog entfernt, alte Antwort über exakte Requestidentität und `Response.finished()` beendet, keine alte Storage-/Finishaktion, neue Instanz unabhängig;
- mobiler Tastaturretry bei 390 × 844 ohne horizontalen Überlauf.

Aggregat aus 26 JSON-Belegen: **616 simulierte API-Requests, 57 Prepares, 29 Finishaufrufe einschließlich zweier absichtlich unvollständiger Prüfungen, 27 bestätigte Objekte, 27 TUS-POSTs, zwei PATCH-Anfragen einschließlich des abgebrochenen Versuchs und ein HEAD; null Seitenfehler und null ungemockte externe Requests.** Bytehash und Objectpath stehen pro Fall in `prepare-evidence.json`. Synthetische Bytes sind keine Codec-/Wiedergabe- oder echte Geräteabnahme.

## Ablauf, Regression und Belege

Nach Umgebungsunterbrechung wurden zunächst die 22 belegten Erfolge des Erstlaufs erhalten; Mobilfall separat bestanden. Der verbleibende Fall hatte ein falsches Testlabel („Lernen“ statt „Lernhub“), keinen Appfehler. Der korrigierte Fall wurde auf echten React-Unmount verstärkt und separat bestanden. Anschließend wurde die Fixture nach lesendem Review gegen Objektüberschreibung verschärft und mit vier betroffenen Fällen geprüft. Weil der gemeinsame Complete-Helper nun den genauen POSTcount verlangt, lief die finale 26er-Runde einmal auf dem neuen Testfreeze. Die alten Logs bleiben zur Nachvollziehbarkeit erhalten.

```sh
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-2b-playwright.config.mjs tests/video-prepare-identity.spec.js --output=/tmp/teamhub-2b-acceptance-final-results
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-2b-playwright.config.mjs tests/course-videos.spec.js tests/video-recording-recovery.spec.js tests/video-draft-switch.qa.spec.js --output=/tmp/teamhub-2b-regression-results
node --test --test-isolation=none tests/course-video-model.test.mjs
VITE_SUPABASE_URL=https://teamhub-test.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_2b_synthetic npm run build
```

Die unveränderte Video-/1Y-/Dialogregression bestand mit **56 Browserfällen (1,4 Minuten)**, die Modellprüfung mit **vier Fällen**, der synthetisch konfigurierte **Build inklusive Standaloneausgabe (3,94 Sekunden)** ebenfalls. Vites vorhandener Größenhinweis ist keine Fehlerdiagnose dieses Pakets. `git diff --check` ist grün; App/Fixture/Spec blieben während der finalen Läufe hashgleich (`/tmp/teamhub-2b-test-freeze.sha256`).

Logs: `/tmp/teamhub-2b-{acceptance-final,regression,model,build}.log`; Einzelbelege unter `/tmp/teamhub-2b-acceptance-final-results`; Aggregat `/tmp/teamhub-2b-observations.json`. Finale vier Dateien und Übergabepatch: `/tmp/teamhub-2b-handoff.sha256`, `/tmp/teamhub-2b-handoff.patch`. Die temporäre Playwrightkonfiguration verwendet ausschließlich eigenen Port 5175, `reuseExistingServer:false`, und gehört nicht zum Patch. Kein vollständiger CI-/Produktionsnachweis durch diesen Entwicklungsauftrag.

## Unabhängige vollständige Abnahme

Der gemeinsame eingefrorene Stand `/tmp/teamhub-paket2b-final-zpp3olfg` bestand getrennt vom Implementierungs-Agenten:

- **602 Browserfälle (11,7 Minuten)**, jeder genau einmal, ohne Fehler, ausgelassene Fälle oder Wiederholungen;
- **249 Datenbank-/Modelltests**, **13 Zugriffsdiensttests** und **9 ausschließlich gemockte Assistenttests**, jeweils ohne Auslassungen;
- synthetischen Build (4,06 Sekunden) und Prüfung des kompilierten Produktionspakets; sämtliche Netzwerkanfragen im Produktionstest waren simuliert;
- **212 unveränderte Coredateien** vor/nach der Prüfung, jeweils auch gegen den Hauptcheckout geprüft; 84 gültige relative Dokumentationsziele in neun relevanten Dateien.

Die drei eigenständig erwartungsbasiert formulierten Gegenproben verwenden die separat quellengeprüfte Transportfixture. Sie kombinieren identische sichtbare Metadaten mit anderer Fileinstanz und alten Recordercallbacks, Undo vor/nach tatsächlich weiterem Prepare sowie verlorene bereits abgeschlossene Finishantwort mit anschließendem Known-Ticket-Retry. Ihre finalen Belege zeigen 72 simulierte Requests, acht Prepares, vier Finishaufrufe, sechs modellierte Zeilen und drei bestätigte Objekte mit genau drei TUS-POSTs. Nach der verlorenen Finishantwort entstehen weder ein neuer Prepare noch ein erneuter Storageaufruf. Alle JavaScript- und ungemockten Externalfehlerlisten sind leer.

Der Entwickler-26er-Teil im finalen Gesamtlauf protokolliert 617 Requests statt der 616 seines separaten Entwicklerlaufs. Der einzige Unterschied ist ein zusätzlicher **lesender** Aufruf `POST /rest/v1/rpc/learning_video_library`; Prepare-, Finish- und Storagezähler sind identisch. Beide Laufzahlen bleiben getrennt dokumentiert.

Die finalen 390-Pixel-Bilder zeigen Fehlerhinweis, lesbaren Gold-Retrybutton nach Ende der endlichen CSS-Transition und korrekte Readykarte ohne horizontalen Überlauf. Ein früheres einzelnes Fehlerbild zeigte einen scheinbar leeren Button. Eine gezielte unveränderte Diagnose (ein Fall, 4,1 Sekunden) bestätigte den zugänglichen Namen, aktivierten Button, endliche 150-ms-Hintergrundtransition und lesbaren stabilen Zustand bei unveränderten Requests/Zeilen/Bytes. Die genaue Pixelursache des früheren Einzelbilds wird rückwirkend nicht als bewiesen dargestellt; es gibt keinen belegten persistenten UI-Regressionsblocker und keine daraus abgeleitete App-/CSSänderung. Screenshotadapter warten jetzt die tatsächliche endliche Animation ab und sichern Fehler-, Retry- und Readyansicht getrennt.

Belege: `/tmp/teamhub-2b-final-independent-qa-proof.json`, `/tmp/teamhub-2b-qa-{build,browser,db,access,assistant,production}.log`, `/tmp/teamhub-2b-final-full-results`, `/tmp/teamhub-2b-manifest.json`; vorbereitende Gegenproben `/tmp/teamhub-2b-independent-results`, separate Bilddiagnose `/tmp/teamhub-2b-visual-results`. Die endgültige gesamte Suite enthält die unveränderten Geschäftsassertionen der drei Gegenproben samt stabilisiertem Screenshotadapter.

Diese Freigabe ist lokal. Echte Storage-/Rollen-/Geräte-/Codec-/Postfach-/Backupabnahmen bleiben offen. Generativer Modellbetrieb bleibt zurückgestellt. Vor Veröffentlichung benötigt der neue exakte Commit einen erfolgreichen vollständigen GitHub-Workflow samt Pages-Deploy; der Lead prüft außerdem dessen Quell-/Dokumentationshashes und den tatsächlichen Hauptstand.

## Grenzen und Rückweg

Die Versuchidentität lebt nur in der geöffneten Captureinstanz. Keine Zusage für Neuladen, Tab-Schließen, Crash, Sitzungsende oder Wiederherstellung lokaler Videos nach 2A-Scope-Unmount. Vorhandener TUS-Fingerprint-/Resume-Storage bleibt unverändert. Kein deterministischer Garbage-Collectiontest wird behauptet; WeakMap ohne Rückreferenz und explizite Resetpunkte sind quellengeprüft.

Eine zuvor unklar angelegte Uploadzeile bleibt bestehen und zählt weiterhin zur bestehenden Zehnergrenze. Ein neues explizites Vorhaben kann daher eine weitere Zeile anlegen; keine automatische Altzeilenbereinigung, Quotaänderung oder serverseitige Umdeutung. Bekannte Tickets folgen weiterhin ihrem bisherigen gebundenen Resumeablauf.

Rückweg: die einzige Appänderung samt drei neuen Testdateien und dieser Paketdoku zurücknehmen. Keine SQL-Rückmigration und keine Datenbereinigung. Unabhängige QA, exakte Commit-CI und Veröffentlichung erfolgen getrennt durch den Lead.


## Veröffentlichungsnachtrag vom 07.12.2026

Die oben noch offene exakte Commitprüfung und Veröffentlichung sind inzwischen erfolgreich abgeschlossen: `412b5cd527daf98e77aa7dc7e2c1c2120c4a809b`, [Workflow 47402237166](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/47402237166), alle **602 Browserfälle (12,6 Minuten)**, Datenbank-/Dienstprüfungen, Build und kompilierten Produktionstest bestanden. Alle 18 Build- und drei Deployschritte sind erfolgreich; Pages wurde am **04.12.2026 um 19:05:49 UTC** bereitgestellt. Alle 212 finalen Coredateien und vier Dokumentationsdateien stimmten mit dem veröffentlichten Commitinhalt überein. Die früheren Vorveröffentlichungsaussagen sind historische Übergabestände, kein offener erneuter Rolloutauftrag.

Der Hauptstand ist anschließend extern auf `c1ed5c57db45fcb886b7c7dd724811dc77135b11` weitergelaufen. Der Lead hat diesen Nachfolger am 07.12. ohne Überschreiben übernommen und dessen eigenen erfolgreichen 605er-Workflow getrennt geprüft. Die 2B-Veröffentlichung bleibt ein belegter historischer Release; sie ersetzt keine unabhängige Bewertung späterer Änderungen. Echte Medien-/Rollen-/Postfach-/Backupprüfungen und das Unternehmensgesamtziel bleiben offen.
