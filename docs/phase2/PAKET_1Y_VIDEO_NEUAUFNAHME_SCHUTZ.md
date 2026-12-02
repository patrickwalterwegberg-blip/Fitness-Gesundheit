# Paket 1Y – Vorherigen Clip bei fehlgeschlagener Neuaufnahme erhalten

Stand: 30.11.2026. **Übernommen und unabhängig lokal vollständig abgenommen; Veröffentlichung benötigt noch den erfolgreichen Workflow des exakten neuen Commits.** Die Entwicklung erfolgte ausschließlich in der eigenen Arbeitskopie `/tmp/teamhub-paket1y-video-review-_t_qnvsz`, Branch `codex/1y-video-loss-review-20261130`, Basis `07243b6`, mit eigenem Port 5175. Nach erfolgreicher 1X-Veröffentlichung übernahm der Lead die vier geprüften Dateien bytegleich auf den bestätigten Stand `9638999`; der Patch war ohne Konflikt anwendbar.

**Veröffentlichungsnachtrag, geprüft am 02.12.2026:** Commit `16a8df0719930803fbd58cf6b82a38c0f99a1acd` wurde am 30.11.2026 um 21:42:42 UTC erfolgreich bereitgestellt. [Workflow 46517911569](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46517911569) bestand mit allen **520 Browserfällen (8,5 Minuten)**, Datenbank-/Dienstprüfungen und Produktionstest; Buildjob `142198434337` und Deployjob `142204207828` gehören zum exakten Commit und sind erfolgreich. Die 201 Coredateien stimmen mit dem unabhängig geprüften Stand und dem veröffentlichten Commit überein. Die folgenden Vorveröffentlichungshinweise dokumentieren den damaligen Stand; kein erneuter Rollout erforderlich. Echte Geräte-, Rechte- und Betriebsabnahmen bleiben offen.

## Einordnung und neuer Auftrag

Die Untersuchung auf unverändertem Ausgangscode ist abgeschlossen: `/tmp/teamhub-1y-video-review.md`, Log `/tmp/teamhub-1y-repro.log`, Belege unter `/tmp/teamhub-1y-investigation`.

Zehn Beobachtungs-/Kontrollfälle bestätigen: Kamera öffnen/ausschalten und verweigerter Kamerazugriff erhalten die Auswahl. Nach begonnenem zweitem Recording wird der ungesicherte Erstclip dagegen aus der Oberfläche entfernt; ein leeres Ergebnis, Recorderfehler oder Verwerfen bringt ihn nicht zurück. Bewusste gültige Datei-/Handykameradateiwahl ersetzt die Auswahl erwartbar.

**Das ist kein behaupteter P1 oder alter 1D-Vertragsbruch.** [Paket 1D](PAKET_1D_VIDEO_UND_FORMULARSCHUTZ.md) nimmt Dateiersatz innerhalb des Aufnahmeformulars ausdrücklich aus; der damalige Test erwartet beim Recordingstart sogar eine entfernte alte Vorschau. 1G erweitert nur die Dialog-Schließfläche. 1Y ist die anschließend ausdrücklich freigegebene kleine Schutz-Erweiterung für den bestehenden Videoablauf.

Neues Soll: Vorherige noch nicht hochgeladene lokale Datei, eigener Titel und Studio bleiben bei leerer, fehlgeschlagener oder ausdrücklich verworfener Neuaufnahme verfügbar. Erst ein erfolgreich erzeugter **gültiger** neuer Clip ersetzt sie. Eine bewusst gewählte gültige neue Datei oder Handykameradatei ersetzt die Auswahl weiterhin direkt.

## Begrenzte Änderung

Nur Anwendungscode in `src/CourseVideoCapture.jsx`:

- Eine lokale Ref hält während der Neuaufnahme das bisherige unveränderte File-Objekt, Titel und Studio. Die alte Vorschau bleibt während des Recordings wie bisher verborgen. Kein zweiter Speicherort, keine Datenbank und kein automatisch angelegter Upload.
- Bei leerem Ergebnis, Fehler, Verwerfen oder ungültigem neuen Ergebnis wird der vorige Stand einmalig wiederhergestellt. Der sichtbare Hinweis lautet „Deine vorherige Videoauswahl wurde beibehalten.“ Der wiederhergestellte Blob-Link darf neu sein; Dateiinhalt und Name bleiben gleich.
- Erst nach erfolgreichem `validateVideo()` wird die alte Ref freigegeben und die neue gültige Aufnahme übernommen.
- Ohne vorhandenen Altclip bleiben die bisherigen Abläufe erhalten: leer/Fehler/Verwerfen führt zum leeren Editor; ein nichtleeres, aber ungültiges Erstaufnahme-Ergebnis bleibt wie bisher lokal sicherbar und wird vor jedem Upload erneut validiert.
- Recorder-, Timer- und Daten-Callbacks gehören zur genauen Recorderinstanz und Versuchsgeneration. Der Guard steht vor Track-, Timer- und Chunkänderungen. Abbruch invalidiert die Instanz vor `stop()`, damit error → stop und spätere alte data/stop/error-Callbacks keinen restaurierten oder danach aufgenommenen Clip verändern.
- Unmount invalidiert die Generation, verwirft die lokale Ref und Chunks, beendet Timer/Tracks und ignoriert späte Callbacks. Nach einem Restore entfernt ein bewusstes „Auswahl verwerfen“ die Auswahl weiterhin; der neue Behalten-Hinweis wird dabei ebenfalls entfernt.

Dateiwahl, Upload-/Wiederaufnahmetickets, vorhandene Dateiidentitätsprüfung und Bibliotheks-Wechselentscheidungen werden nicht umgebaut. Die allgemeinen Videohinweise in [VIDEOSTUDIO_UND_PRUEFUNGEN.md](../VIDEOSTUDIO_UND_PRUEFUNGEN.md) beschreiben den neuen lokalen Schutz und seine Grenzen.

## Gezielter Nachweis

```sh
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-1y-playwright.config.mjs tests/video-recording-recovery.spec.js --reporter=line
```

**18 neue Fälle bestanden (27,9 Sekunden)** auf eingefrorenen Anwendungssourcen:

- Originalbytes, ursprünglicher Dateiname, eigener Titel und Studio nach leerem Ergebnis, asynchronem Fehler und Verwerfen; tatsächlicher Download über den vorhandenen Sicherungslink;
- Kamera-/Berechtigungsfehler und synchroner Recorder-start-Fehler erhalten den Altclip;
- ungültiger MIME- und Größenersatz erhalten den validen Altclip; gültiger Erfolg liefert die neuen Bytes;
- error → verzögerter stop/data: eine aktive dritte Aufnahme behält ihre Tracks und liefert unverfälschte dritte Bytes; ein bereits abgeschlossener dritter Clip bleibt ebenfalls erhalten;
- späteres bewusstes Verwerfen nach Restore stellt nichts erneut her;
- nach Restore greift der bestehende Bibliotheks-Schließschutz wieder; laufendes Recording hält die vorhandenen Bedienungssperren;
- ohne Altclip bleibt der bisherige Ablauf erhalten, einschließlich lokal sicherbarem ungültigem Erstresultat und lokaler Uploadvalidierung;
- bewusste gültige Datei-/Handykameradateiwahl ersetzt weiterhin ohne neue Verlustabfrage;
- Unmount stoppt Tracks; spätes stop/data/error erzeugt weder Restore noch Einträge im frisch geöffneten Editor.

Die neuen Fälle ersetzen `MediaRecorder` und `getUserMedia` vollständig durch synthetische Implementierungen. Sie erfordern keine tatsächliche Kamera-/Mikrofonfreigabe und verwenden keine echten Medien. Alle API-Requests werden erfasst und unerwartete Upload-/Storage-/Mutationsaufrufe zurückgewiesen. Log: `/tmp/teamhub-1y-targeted-final.log`; JSON-Berichte, Downloaddatenprüfungen und Screenshots: `/tmp/teamhub-1y-evidence/targeted`.

## Bestehende Prüfungen und Ergebnis

```sh
CHROMIUM_PATH=/usr/bin/chromium npx playwright test --config=/tmp/teamhub-1y-playwright.config.mjs tests/course-videos.spec.js tests/video-draft-switch.qa.spec.js --reporter=line
node --test --test-isolation=none tests/course-video-model.test.mjs
npm run build
```

Die bestehende Videoregression bestand mit **38 Browserfällen (57,9 Sekunden)**. Die passende Modellprüfung im Projektmodus bestand mit **4 Fällen**, der **Build bestand (4,37 Sekunden)**; `git diff --check` ist ebenfalls grün. Die bereits erfolgreichen Browserläufe wurden nach dem Umgebungswiederanlauf nicht wiederholt. Logs: `/tmp/teamhub-1y-regression.log`, `/tmp/teamhub-1y-model.log`, `/tmp/teamhub-1y-build.log`. Die 18 gezielten JSON-Berichte enthalten 330 simulierte API-Requests, null Upload-/Storage-/Mutationsaufrufe und null JavaScript-Seitenfehler.

`CourseVideoCapture.jsx` war während sämtlicher finalen Entwicklerprüfungen hashgleich; Manifest: `/tmp/teamhub-1y-sourcefreeze.sha256`. Die übrigen 95 getrackten Dateien unter `src/` entsprechen unverändert der Entwicklerbasis. Dateiwahl- und Uploadfunktionskörper wurden zusätzlich bytegleich zur Basis geprüft. Die Entwickler-Browserkonfiguration und ihr Server liegen nur temporär unter `/tmp`, verwenden ausschließlich den eigenen Port 5175 und `reuseExistingServer:false`; die spätere unabhängige Gesamtabnahme nutzt die reguläre Konfiguration auf Port 5173. Die bestehenden Kamerafälle verwenden Chromiums synthetisches Kameragerät; Upload-/Storageantworten sind simuliert. Keine Appänderung während Browserläufen, keine vollständige Gesamtsuite dieses Entwicklungsauftrags. Dies ist eine Entwicklungsprüfung; unabhängige QA und Übernahme bleiben getrennt.

## Unabhängige vollständige Abnahme

Der gemeinsame eingefrorene Stand `/tmp/teamhub-paket1y-final-mset291e` bestand unabhängig vom Implementierungs-Agenten:

- **520 Browserfälle (9,7 Minuten)**, jeder genau einmal, ohne Fehler, ausgelassene Fälle oder Wiederholungen;
- zusätzlich genau **ein unveränderter Restorefall bei 390 × 844 Pixeln (3,6 Sekunden)** über eine temporäre Konfiguration; die Desktopbilder wurden davor separat gesichert;
- **249 Datenbank-/Modelltests**, **13 Zugriffsdiensttests** und **9 Tests mit simuliertem KI-Dienst**;
- Build mit synthetischer Backendkonfiguration und Test des kompilierten Produktionspakets; sämtliche Netzwerkanfragen im Produktionstest waren simuliert;
- **201 unveränderte Quell-/Test-/Konfigurationsdateien** vor und nach den Prüfungen, jeweils auch gegen den Hauptcheckout geprüft; 14 gültige relative Dokumentationslinks.

Das separate Mobilbild zeigt die wiederhergestellte Vorschau mit ursprünglichem Dateinamen, Sicherungslink, eigenem Titel und Studio sowie erreichbaren Upload-/Verwerfen-/Schließen-Aktionen ohne sichtbaren horizontalen Überlauf. Die Videobytes sind absichtlich synthetisch; daraus folgt keine Wiedergabe-, Codec- oder Geräteabnahme. Der einzelne Mobilfall hatte keine JavaScript-Seitenfehler, keine unerwarteten Schreibaufrufe und beendete beide verwendeten Streams.

Belege: `/tmp/teamhub-1y-qa-{build,browser,db,access,assistant,production}.log`, `/tmp/teamhub-1y-qa-mobile-browser.log`, separate Mobilbilder unter `/tmp/teamhub-1y-qa-mobile-results`, Desktopbilder unter `/tmp/teamhub-1y-qa-desktop-recovery-evidence`, Manifest `/tmp/teamhub-1y-manifest.json`. Dies sind lokale Prüfartefakte ohne Unternehmensdaten. Vor Bereitstellung bleibt die vollständige exakte Commit-CI samt Pages-Deploy erforderlich.

## Grenzen und Rückweg

Diese vorläufige Sicherung lebt nur im geöffneten Editor. Keine Zusage für Neuladen, Tab-Schließen, Browserabsturz, Sitzungsende oder Geräteausfall. Sie verändert keine gespeicherten Videos, keine Kursfreigaben und keine SQL-Funktion. Echte Geräte, Codecs und gehostete Rechte bleiben separat abzunehmen.

Rückweg: ausschließlich den 1Y-Frontendpatch, die neuen Tests und die zugehörigen Dokumentationsabsätze zurücknehmen. Es wurden keine gehosteten Daten oder Originaldateien geändert; keine SQL-Rückmigration oder Wiederherstellung erforderlich. Noch keine Commits, Pushes oder Veröffentlichung durch diesen Entwicklungsauftrag.
