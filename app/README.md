# CallSummarizer – KI Transkription, Diarization & Action Items

CallSummarizer ist eine moderne Web- und Desktop-Anwendung, die Audioaufnahmen, Videodateien oder Live-Sprache aus Meetings (Zoom, Microsoft Teams, Google Meet) transkribiert, Sprecher trennt (Diarization) und strukturierte Zusammenfassungen inklusive Action-Item-Tabelle, Beschlüssen, Risiken und Exporten (PDF, Markdown, E-Mail, Kalender .ics, Salesforce) erstellt.

---

## 📍 Wo befindet sich die App auf deinem Computer?

Das Projekt ist auf deinem Mac an folgendem Ort gespeichert:
```
/Users/cscherm/Documents/Github/call-recorder
```

### Die wichtigsten Ordner:
- **`app/`**: Enthält den Quellcode und die Desktop-Starter (`Start-CallSummarizer.command`).
- **`app/dist/index.html`**: Die fertig gebaute, produktionsbereite Web-App.
- **`app/src/`**: React + TypeScript Komponenten.

> 💡 **Tipp für macOS Finder:** Drücke im Finder `Shift + Command + G`, füge `/Users/cscherm/Documents/Github/call-recorder` ein und drücke Enter, um direkt in den Ordner zu springen.

---

## 💻 Wie wird die App nativ installiert und gestartet?

Da du nicht programmieren musst, gibt es drei sehr einfache Wege, die App wie ein normales Mac-Programm zu nutzen:

### Option 1: Der macOS Doppelklick-Starter (Einfachste Methode)
1. Öffne im Finder den Ordner `call-recorder/app/`.
2. Mache einen Doppelklick auf die Datei **`Start-CallSummarizer.command`**.
3. Das Skript startet **`npm run dev`** (Vite auf `http://127.0.0.1:5173`) inkl. **Gemini-CLI-Bridge** (`/api/gemini`) und öffnet die App in einem Desktop-Fenster.

> **Hinweis:** Ein reiner Static-Server auf `dist/` bietet **keine** CLI-Bridge. Für KI ohne API-Key immer den Dev-Server oder `npm run preview` (mit gebautem `dist`) nutzen.

> **💡 macOS Sicherheitshinweis („Apple konnte nicht verifizieren...“):**
> Da macOS bei neu erstellten oder heruntergeladenen Skripten nachfragt:
> - Klicke im Dialog auf **„Fertig“** (oder Abbrechen).
> - Öffne die **Systemeinstellungen → Datenschutz & Sicherheit** und klicke ganz unten bei Sicherheit auf **„Dennoch öffnen“** (Open Anyway).
> - *Alternativ:* Mache im Finder einen **Rechtsklick (oder Control-Klick) auf `Start-CallSummarizer.command` → „Öffnen“** wählen und bestätigen.

*(Für Windows-Nutzer gibt es im selben Ordner die Datei `Start-CallSummarizer.bat`)*

### Option 2: Als App im Dock installieren (1-Klick über den Browser)
Wenn die App im Browser geöffnet ist:
- **In Google Chrome / Microsoft Edge:** Klicke rechts oben in der Adressleiste auf das kleine Installations-Symbol („App installieren“) oder im Menü auf **„In Fenster öffnen / App installieren“**. Die App wird direkt als Desktop-Anwendung mit eigenem Icon in deinen Programme-Ordner und ins Dock gelegt.
- **In Safari (macOS Sonoma / neuere Versionen):** Klicke in der Menüleiste auf **Ablage > Zum Dock hinzufügen**.

### Option 3: Nativer Start via Electron Desktop
Falls du Node.js installiert hast, kannst du im Ordner `app` im Terminal folgenden Befehl ausführen:
```bash
npx electron .
```
Dies öffnet CallSummarizer als native Electron-App mit Menüleiste, Tastaturkürzeln (`Cmd+N`, `Cmd+D`, `Cmd+P`) und Systemintegration.

---

## 🐙 Kann das Projekt auf deinen GitHub Account geschoben werden?

**Ja, absolut!** Du kannst das Projekt jederzeit auf deinen persönlichen GitHub Account hochladen. Hier sind die zwei besten Wege:

### Methode A: Mit „GitHub Desktop“ (Empfohlen für Nicht-Programmierer – kein Terminal nötig)
1. Lade **GitHub Desktop** kostenlos von [desktop.github.com](https://desktop.github.com) herunter (falls noch nicht installiert) und melde dich mit deinem GitHub-Konto an.
2. Klicke im Menü auf **File > Add Local Repository...** (oder drücke `Cmd + O`).
3. Klicke auf **Choose...** und wähle den Ordner aus:
   `/Users/cscherm/Documents/Github/call-recorder`
4. Falls gefragt wird: Klicke auf **„create a repository“** und dann auf **Add Repository**.
5. Klicke oben in der Leiste auf **„Publish repository“**.
6. Vergib einen Namen (z. B. `call-summarizer`), wähle optional *„Keep this code private“* (wenn nur du den Code sehen sollst) und klicke auf **Publish Repository**.
7. **Fertig!** Dein gesamtes Projekt ist nun sicher in deinem GitHub Account gesichert.

### Methode B: Über das macOS Terminal
1. Erstelle auf [github.com](https://github.com) ein neues, leeres Repository (z. B. `call-recorder`).
2. Öffne das Terminal und gib folgende Befehle ein (ersetze `DEIN-BENUTZERNAME` mit deinem GitHub-Namen):
```bash
cd /Users/cscherm/Documents/Github/call-recorder
git init
git add .
git commit -m "Initial commit CallSummarizer"
git branch -M main
git remote add origin https://github.com/DEIN-BENUTZERNAME/call-recorder.git
git push -u origin main
```

---

## 🚀 Lokaler Schnellstart & Bauen

### Bauen (Produktions-Bundle aktualisieren)
```bash
cd app
npm install
npm run build
```
Der Produktions-Bundle befindet sich anschließend in `app/dist/index.html`.

### Lokalen Server starten
```bash
cd app
npx serve dist
# oder mit Python:
python3 -m http.server 8081 --directory dist
```

Öffne anschließend **http://localhost:8081** im Browser.

---

## 🔑 Google CLI Authentifizierung
Die Anwendung unterstützt die direkte Authentifizierung mit dem Google Gemini CLI:
1. Klicke in der Menüleiste oder in den Einstellungen auf **„Google CLI: Authentifizierung“**.
2. Wähle **1-Klick Login**, führe im Terminal `gemini auth login` oder `gcloud auth application-default login` aus, oder hinterlege deinen Google Gemini API-Schlüssel.
3. Klicke auf **„Verbindung testen & verifizieren“**, um Latenz und Modell-Verfügbarkeit (Gemini 1.5 Pro / Flash) in Echtzeit zu prüfen.

---

## 🛡️ Datenschutz & DSGVO (EU-Standard)
- **Einwilligung vor Mikrofon:** Live-Aufnahme (Call & Diktat) startet erst nach bestätigter Checkbox (§ 201 StGB / DSGVO). Globale Einwilligung kann in den Einstellungen gespeichert werden.
- **Lokale Datenhaltung:** Metadaten und Transkripte in `localStorage`; **Call-Audio** in **IndexedDB** (nicht in `localStorage`).
- **Google Gemini:** Transkripte und optional Audio werden zur Analyse an die **lokale Gemini CLI** oder (falls konfiguriert) die **Google Generative Language API** übertragen. Es gibt **keine technische Garantie**, dass Google die Daten nicht für Modellverbesserung nutzt — siehe Anbieterbedingungen.
- **Upload-Limit:** Audio/Video-Upload ca. **15 MB** (RAM/Base64-Pfad).
- **Datenlöschung:** Einzelne Calls oder alle lokalen Daten in den Einstellungen löschbar; optional „Audio nach Transkription löschen“.
