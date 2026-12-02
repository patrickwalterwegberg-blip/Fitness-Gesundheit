# Teamhub verwalten

Stand: 02.12.2026. Einstieg für Geschäftsleitung und berechtigte Studioleitungen. Die verlinkten Detailanleitungen beschreiben den jeweiligen Umfang. Eine sichtbare Aktion ersetzt nicht die serverseitige Berechtigungsprüfung; Rolle, Studio sowie Bereichs- und Funktionsfreigaben wirken zusammen.

## Arbeitsumgebung und aktueller Prüfstand

Verwende für gemeinsame Arbeitsabläufe den [angemeldeten Teamzugang](https://patrickwalterwegberg-blip.github.io/Fitness-Gesundheit/login.html). Die gekennzeichnete **Demo** speichert Daten separat im jeweiligen Browser. Ihre CRM-, Marketing-, Lager- und weiteren Vorschauen sind keine gemeinsam angebundenen Unternehmensprozesse.

Der zuletzt für diese Anleitung bestätigte Release ist `16a8df0`: [Workflow 46517911569](https://github.com/patrickwalterwegberg-blip/Fitness-Gesundheit/actions/runs/46517911569), 520 Browserfälle und Produktionstest erfolgreich, Bereitstellung am 30.11.2026 um 21:42:42 UTC. Automatisierte Backendantworten sind simuliert. Echte Rollen-/Studio-, Postfach- und Geräteabnahmen sowie Backup-Wiederherstellung bleiben gesonderte Nachweise. [Aktueller Arbeitsstand](phase2/AUTONOMER_ARBEITSSTAND.md), [Abnahmecheckliste](ABNAHME_CHECKLISTE.md).

Für das eigene Konto wurden angekommener Anmeldelink und funktionierender Passwortwechsel/-login vom Betreiber gemeldet. Die aktuelle vollständige Einladung mit einem weiteren Mitarbeiterpostfach und die Anbieter-/Domainprüfung bleiben getrennt offen.

## Mitarbeiter aufnehmen und Rechte pflegen

1. Öffne **Mitarbeiterzugänge**, prüfe vorhandene Konten und lade die neue Person über den dafür vorgesehenen Dialog ein. Verwende ihre persönliche Firmen-E-Mail-Adresse und die tatsächlich benötigten Studios.
2. Wähle die passende Grundrolle. Ergänze einzelne Funktionen gezielt, wenn die Person dafür nicht die ganze andere Rolle erhalten soll. Prüfe Bereichsfreigabe und Funktionsrecht zusammen.
3. Wähle bei Bedarf einen veröffentlichten Onboardingplan. Prüfe die Vorschau, Mentor und Zuweisung. Mailanforderung und Onboardingzuweisung haben getrennte Ergebnisse; eine gezielte Wiederholung der Zuweisung fordert keine weitere Mail an.
4. Bestätige mit der Person die tatsächliche Anmeldung und die richtigen Studios/Funktionen. Eine erfolgreiche Versandanforderung allein belegt keine Zustellung. Prüfe Passwortwiederherstellung und Sperrung getrennt.

[Zugänge und Profile](MITARBEITERZUGAENGE.md) · [Einzelrechte](FUNKTIONSRECHTE.md) · [Einladung mit Onboarding](EINLADUNG_MIT_ONBOARDING.md) · [E-Mail-Abnahme](EMAIL_ABNAHME_SCHRITT_FUER_SCHRITT.md).

## Inhalte und Arbeitsabläufe pflegen

| Aufgabe | Vorgehen und Detailanleitung |
| --- | --- |
| Startseite | Links, Neuigkeiten und Ansprechpartner mit passenden Studio-/Rollenfreigaben pflegen. Die berechtigten Hinzufügen-Aktionen erscheinen auch bei leeren Bereichen. [Startseite und Profile](STARTSEITE_UND_PROFILE.md) |
| Aufgaben und Termine | Teamaufgaben gezielt zuweisen und Termine im Kalender anlegen. Wiederholungen und Gerätewartungen gemeinsam prüfen; für halbjährliche Wiederholung **Monatlich**, Abstand **6** wählen. [Kalender, Aufgaben und Glocke](KALENDER_AUFGABEN_BENACHRICHTIGUNGEN.md) |
| Wissen und Originaldateien | Entwurf hochladen, prüfen und die passende Version freigeben. Standort-/Rollenfreigaben beachten; private Dateibereiche nicht zur Fehlerbehebung öffentlich machen. [Dateien und Wissen](DATEIEN_WISSEN_NUTZER.md) |
| Kurse und Videos | Inhalte, Wissenscheck, Bestehensregeln und gegebenenfalls Praxisanforderung festlegen, dann persönlich zuweisen. Praxiseinweisungen nur nach tatsächlicher Durchführung bestätigen. [Videostudio und Prüfungen](VIDEOSTUDIO_UND_PRUEFUNGEN.md) |
| Onboarding | Veröffentlichten Plan zuweisen, Zuständigkeiten und Fortschritt prüfen; Lern- und Praxisbestätigung getrennt behandeln. [Onboarding](MITARBEITER_ONBOARDING.md) |
| Controlling | Studio und Person bewusst wählen; den Zeitraum für Aufgabenabschlüsse festlegen. Dieser Zeitraumfilter begrenzt nicht zugleich Quiz-, Praxis- und Lernfortschrittsdaten. Nachweisarten unterscheiden und den angebotenen CSV-Export prüfen. [Module und Controlling](MODULE_UND_CONTROLLING.md) |
| Rückmeldungen | Freigegebene Chats verwalten und Feedback nach Zuständigkeit bearbeiten. [Chat, Feedback und Freigaben](CHAT_FEEDBACK_RECHTE.md) |

Der persönliche Lernnachweis bietet eine servergeprüfte Vorschau mit Druck-/PDF-Ausgabe. CSV im Controlling ist ein anderes Exportformat; eine allgemeine Excel-/PDF-Ausgabe für alle Controllingansichten wird damit nicht zugesagt.

## Sicher betreiben und Änderungen abnehmen

- Nutze die lesende **Betriebsprüfung** als Bestandsaufnahme. Sie bestätigt weder Mailzustellung, sichere Rechte in jeder Rolle, vollständige Originaldateien noch einen Restore. Auffälligkeiten gezielt untersuchen, keine automatische Datenbereinigung daraus ableiten. [Betriebsprüfung](BETRIEBSPRUEFUNG.md).
- GitHub Pages veröffentlicht die Oberfläche. Datenbankmigrationen, Maildienst und SMTP werden dadurch nicht installiert. Führe nur die für den bestätigten Projektstand erforderliche Migration samt Voraussetzungen aus; keine alten Komplettmigrationen oder Rückwegdateien ungezielt darüber ausführen. [Backend](BACKEND.md).
- SQL 018 und 019 wurden vom Betreiber als erfolgreich ausgeführt gemeldet; SQL 017 ist noch nicht bestätigt. Das ist keine unabhängige Prüfung der heutigen gehosteten Funktionskörper. [Prüfstand und offene Nachweise](phase2/AUTONOMER_ARBEITSSTAND.md).
- Bestätige vor der Unternehmensfreigabe echte Rollen-/Studiogrenzen, Einladung und Wiederherstellung mit geeignetem Postfach sowie die tatsächlichen Mobilgeräte. Testdaten und reale Abschlüsse trennen; keine Praxisbestätigung erfinden. [Abnahme](ABNAHME_CHECKLISTE.md).
- Lege eine geschützte Sicherung von Datenbank **und Originaldateien** sowie ein getrenntes Wiederherstellungsziel fest. Ein allgemeiner Backuphinweis im Dashboard oder eine lesende SQL-Prüfung ist kein Sicherungs- oder Restorebeleg. [Backup und Wiederherstellung](BACKUP_UND_WIEDERHERSTELLUNG.md), [Protokollvorlage](templates/BACKUP_WIEDERHERSTELLUNGSNACHWEIS.md).
- Unternehmensangaben, Anbietervereinbarungen, Speicherregion, Aufbewahrung und Löschung benötigen eine tatsächliche betriebliche beziehungsweise rechtliche Freigabe. Vorliegende Entwürfe sind kein abgeschlossener Datenschutz-Nachweis. [Datenschutzentwurf](DATENSCHUTZHINWEISE_ENTWURF.md), [Sicherheitsprüfung](SICHERHEIT_UND_DATENSCHUTZ_PRUEFUNG.md).

Generativen Modellbetrieb vorerst nicht aktivieren. Für den gegenwärtigen Arbeitsstand ist die Suche in freigegebenen Originalquellen vorgesehen. Bildschirmaufnahme, Videoschnitt, externer Push-/Erinnerungsmailversand und weitere Anbindungen sind getrennte offene Punkte. [Funktionsinventur](FUNKTIONS_AUDIT.md).

Gib neuen Mitarbeitern die [Kurzanleitung](MITARBEITER_KURZANLEITUNG.md). Bei Störungen Version, Zeitpunkt, Bereich und Schritte festhalten; keine Zugangsdaten, Anmeldelinks oder Datenbankdumps in Chat oder Repository ablegen.
