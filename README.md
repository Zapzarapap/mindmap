# Astwerk

Mindmap-Planer für Planungstreffen. Läuft komplett im Browser, ohne Server.

## Veröffentlichen
1. Alle Dateien ins Hauptverzeichnis des Repos hochladen.
2. Settings → Pages → "Deploy from a branch" → `main`, `/ (root)`.

## Aktualisieren
Dateien ersetzen und in `sw.js` die `VERSION` hochzählen.

## Daten
Gespeichert wird im Browser (localStorage), nicht im Repo. Sicherungen über "Export JSON".
