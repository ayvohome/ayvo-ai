# Ayvo AI: ai.ayvo-home.eu

Oberfläche von https://ai.ayvo-home.eu. Seiten, Gestaltung und Skripte liegen in `public/`.

- `site.json`: welche Adresse welche Datei zeigt
- `server.js`: liefert diese Dateien aus. Anmeldung, `/api` und alle Daten kommen weiter vom Ayvo-Bot ([ayvo-web-bot](https://github.com/CSchramme/ayvo-web-bot)).

## Lokal ansehen

```sh
BOT_URL=http://localhost:3001 npm start
```

Ohne laufenden Bot siehst du die Seiten, aber keine Daten. Port: 3000 oder `PORT`.

## Veröffentlichen

In der Server-Verwaltung unter **Domains** ist dieses Repository mit ai.ayvo-home.eu verbunden. Nach einem Push auf `main` dort **Jetzt aktualisieren**. Antwortet die neue Version nicht, läuft die bisherige weiter.

Geheimnisse gehören nie in dieses Repository.
