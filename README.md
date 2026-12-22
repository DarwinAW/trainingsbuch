# Trainingsbuch

Installierbare Web-App, die Satz für Satz durch das Krafttraining führt. Läuft ohne Server und ohne Internet, alle Daten bleiben am eigenen Gerät.

Stand: Mini-Test mit einem laufenden Training, Pausentimer und Speichern am Gerät.

Dieses Repository ist öffentlich und enthält nur Programmcode und erfundene Testdaten, niemals echte Trainings, Gewichte, Orte oder Sicherungen.

## Prüfen

    node tests/check.mjs          # Sprachdateien, Dateiliste, eigene Namen, Kontraste
    python3 tests/handy.py        # Durchlauf im Handy-Format (Playwright)

Mit `NACHBAR=/pfad/zum/filmtagebuch` prüft der Durchlauf auch, dass sich beide Apps unter derselben Adresse nicht stören.

## Aufbau

- `js/store.js`: einziger Zugang zum Speicher (IndexedDB, im Mini-Test `trainingsbuch-test`)
- `js/run.js`: laufendes Training und Pause, `js/timer.js`: Ton, Vibration, wacher Bildschirm
- `js/catalog.js`: Übungen und Vorlage des Mini-Tests
- `css/themes.css`: alle Farben
- `js/lang/`: alle Texte in beiden Sprachen
- `js/version.js`: Versionsnummer, bei jeder Veröffentlichung erhöhen

## Schriften

Anton, Barlow Condensed und Figtree, jeweils SIL Open Font License 1.1 (siehe `fonts/LICENSES.txt`).
