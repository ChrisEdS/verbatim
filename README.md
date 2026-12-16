# CallSummarizer

Lokale Web-App für Meeting-Aufnahmen, Gemini-Transkription, Sprechertrennung und Action Items.

Repo: [github.com/ChrisEdS/call-recorder](https://github.com/ChrisEdS/call-recorder)  
Die App liegt in `app/` (React 18, TypeScript, Vite).

## Funktionen

- Live-Aufnahme (Mikrofon) und Datei-Upload (MP3, M4A, WAV, WebM, MP4)
- Transkript mit Sprechertrennung, Kurzfassung, Themen, Beschlüssen, Risiken und To-Dos
- Diktat-Home inkl. Wörterbuch, Snippets, Schreibstil und Scratchpad
- Export: Markdown, Druck/PDF, E-Mail-Entwurf (`mailto:`), Kalender (`.ics`)
- Optional: Trello-Board aus To-Dos (eigener API-Key/Token)
- Salesforce: lokale Notiz zum Kopieren — **keine** Salesforce-Anbindung
- UI auf Deutsch/Englisch, Dark/Light

KI läuft über die **lokale Gemini CLI** (Dev-/Preview-Server) oder optional über einen Gemini-API-Schlüssel (`x-goog-api-key`). OpenAI- und Anthropic-Keys gibt es in den Einstellungen nicht mehr.

## Voraussetzungen

- [Node.js](https://nodejs.org/) 20 (CI nutzt Node 20)
- Optional für KI ohne API-Key: [Gemini CLI](https://github.com/google-gemini/gemini-cli) im PATH, angemeldet (`gemini auth login` oder `gcloud auth application-default login`)

## Schnellstart

Im geklonten Repo:

```bash
cd app
npm install
npm run dev
```

Dann **http://127.0.0.1:3000** öffnen (Vite-Host `127.0.0.1`, Port `3000`).

Ohne `npm run dev` bzw. `npm run preview` fehlt die Gemini-CLI-Bridge (`/api/gemini`). Ein reiner Static-Server auf `dist/` reicht für KI ohne API-Key nicht.

### Desktop-Starter

- **macOS:** `app/Start-CallSummarizer.command` (Doppelklick) startet `npm run dev` und öffnet die App.
- **Windows:** `app/Start-CallSummarizer.bat`

Falls macOS das Skript blockiert: Rechtsklick → Öffnen, oder in Datenschutz & Sicherheit „Dennoch öffnen“.

### Electron (optional)

Kein gebündeltes Desktop-Produkt. Nach `npm run build` im Ordner `app`:

```bash
npx electron electron-main.cjs
```

Lädt `app/dist/index.html`. Die CLI-Bridge ist in diesem Modus **nicht** aktiv — für Gemini CLI weiter Dev- oder Preview-Server nutzen.

## Scripts (`app/`)

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Vite-Dev-Server + Gemini-CLI-Bridge |
| `npm run build` | TypeScript-Check + Produktions-Bundle (`app/dist`) |
| `npm run preview` | Gebautes Bundle auf Port 3000 **mit** CLI-Bridge |
| `npm test` | Vitest |
| `npm run lint` | ESLint (`src` und `server`) |

CI (`.github/workflows/ci.yml`): `npm ci`, Tests, `tsc --noEmit`, Lint.

## Datenschutz

- **Einwilligung vor dem Mikrofon:** Live-Aufnahme und Diktat starten erst nach bestätigter Checkbox. Aufnahmen nichtöffentlicher Gespräche ohne Einwilligung können nach **§ 201 StGB** strafbar sein. Eine globale Einwilligung kann in den Einstellungen gespeichert werden.
- **Lokal:** Call-Metadaten und Transkripte in `localStorage`; **Audio in IndexedDB**. Beides unverschlüsselt im Browser, nicht in der Cloud dieses Repos.
- **Google Gemini:** Audio und Transkripte gehen zur Analyse an die lokale Gemini CLI oder (falls gesetzt) an die Google Generative Language API. Es gibt **keine** technische Garantie, dass Google die Daten nicht für Modelltraining nutzt — siehe Anbieterbedingungen.
- **Upload-Limit:** ca. **15 MB** pro Datei (Browser-/Base64-Pfad).
- **Löschen:** einzelne Calls oder alle lokalen Daten in den Einstellungen; optional Audio nach Transkription entfernen.
- API-Schlüssel bleiben lokal und sind nicht verschlüsselt.
