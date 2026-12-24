# Trainingsbuch

Installierbare Web-App, die Satz für Satz durch das Krafttraining führt. Läuft ohne Internet, die Daten liegen am eigenen Gerät. Wer sich anmeldet, gleicht sie zusätzlich über ein Konto (Firebase) zwischen Geräten ab.

Funktionen: Vorschlag für das nächste Training, laufendes Training mit einer Übung pro Bildschirm, Vorschläge Satz für Satz, Pausentimer, Verlauf und Statistik mit Wochenbild, Vorlagen, Übungen und Orte bearbeiten, Sport eintragen, Sicherung und Einspielen, Text-Export, Deutsch und Englisch, fünf Farbwelten.

Dieses Repository ist öffentlich und enthält nur Programmcode und erfundene Testdaten, niemals echte Trainings, Gewichte, Orte oder Sicherungen.

## Prüfen

    node tests/check.mjs          # Sprachdateien, Dateiliste, eigene Namen, Kontraste
    node tests/model.mjs          # Vorschläge, Rekorde, Wochen
    node tests/join.mjs           # Gerät zum ersten Mal mit dem Konto verbinden
    node tests/sync.mjs           # zwei Geräte mit nachgebautem Online-Speicher (Playwright)
    python3 tests/handy.py        # Durchlauf im Handy-Format (Playwright)

Mit `NACHBAR=/pfad/zum/filmtagebuch` prüft der Durchlauf auch, dass sich beide Apps unter derselben Adresse nicht stören.

## Aufbau

- `js/store.js`: einziger Zugang zum Speicher (IndexedDB `trainingsbuch`)
- `js/cloud.js`: Zugang zum Online-Speicher, `js/sync.js`: Ablauf des Abgleichs
- `js/model.js`: Vorschläge, Rekorde, Statistik, Text-Export, Zusammenführen
- `js/catalog.js`: eingebaute Übungen und neutrale Vorlagen
- `js/run.js`: laufendes Training und Pause, `js/timer.js`: Ton, Vibration, wacher Bildschirm
- `js/home.js`, `js/hist.js`, `js/more.js`, `js/edit.js`, `js/poster.js`: Ansichten, `js/archive.js`: Sicherung
- `css/themes.css`: alle Farben, `js/lang/`: alle Texte in beiden Sprachen
- `js/version.js`: Versionsnummer, bei jeder Veröffentlichung erhöhen

## Schriften

Anton, Barlow Condensed und Figtree, jeweils SIL Open Font License 1.1 (siehe `fonts/LICENSES.txt`).
