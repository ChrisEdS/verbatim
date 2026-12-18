# Verbatim

![Verbatim](app/public/logo.svg)

Local-first meeting notes: record a call, get a transcript, summary, and to-dos on this device. Dictation, Plain style, and Prompt Studio sit in the same app.

Repo: [github.com/ChrisEdS/verbatim](https://github.com/ChrisEdS/verbatim)

**[Short manual](docs/manual.md)** — install, first call, dictation, providers, and troubleshooting.

## Install

Mac, Windows, and Linux builds are on [GitHub Releases](https://github.com/ChrisEdS/verbatim/releases). The desktop app opens its own window and serves the UI plus local AI bridges at **http://127.0.0.1:4318**.

An unsigned Mac download sometimes needs this once:

```bash
xattr -dr com.apple.quarantine /Applications/Verbatim.app
```

On first launch, open **Settings**, pick an AI provider, then click **New Call**. The default is Google Gemini CLI (signed-in CLI, no API key). You can also use a Gemini API key, OpenAI, Anthropic, or a local OpenAI-compatible model (Ollama / LM Studio). Anthropic and local models analyze text only — paste a transcript, or use Gemini / OpenAI for recordings.

## Screenshots

Screenshots show fictional demo content; the app itself starts empty.

![Dashboard with sample meeting cards, metrics, and search](docs/screenshots/dashboard.png)

![Call detail with AI summary, topics, and decisions](docs/screenshots/call-detail.png)

![Dictation home with greeting, stats, and voice profile](docs/screenshots/dictation.png)

![New Call modal for live recording or transcript import](docs/screenshots/new-call.png)

## From source

[Node.js](https://nodejs.org/) 20. Optional: [Gemini CLI](https://github.com/google-gemini/gemini-cli) on your PATH, signed in (`gemini auth login` or `gcloud auth application-default login`).

```bash
cd app
npm install
npm run dev
```

Then open **http://127.0.0.1:3000**. A plain static server on `dist/` is not enough — `npm run dev` or `npm run preview` provides `/api/gemini` and `/api/llm`.

- **macOS:** double-click `app/Start-Verbatim.command`
- **Windows:** `app/Start-Verbatim.bat`
- **Electron from the repo:** `cd desktop && npm start`

If macOS blocks the script: right-click → Open, or choose “Open Anyway” in Privacy & Security.

## Privacy

- **Consent before the microphone.** **New Call** will not start recording until you confirm the checkbox. Recording non-public conversations without consent can be a criminal offence under **§ 201 StGB**. The app remembers that confirmation on this device.
- **Local storage.** Call metadata and transcripts live in `localStorage`; **audio in IndexedDB**. Prompt Studio data stays local too. Nothing is encrypted. Prompt Studio does not attach call recordings or transcripts.
- **Chosen AI provider.** Audio and/or transcripts are sent to Gemini (CLI or API), OpenAI, Anthropic, or your local model, depending on Settings. There is **no** technical guarantee that a cloud provider will not use the data for model training — see their terms.
- **Recording limit:** about **100 MB** per live recording.
- **Deletion.** Delete a call from **Calls**. Optionally tick **Automatically delete audio after transcription**. API keys stay in the browser and are not encrypted.

## Develop

The UI is German/English, dark/light. The app lives in `app/` (React 18, TypeScript, Vite).

| Command (`app/`) | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server + Gemini CLI and LLM proxy |
| `npm run build` | TypeScript check + production bundle (`app/dist`) |
| `npm run preview` | Built bundle on port 3000 **with** CLI and LLM proxy |
| `npm test` | Vitest |
| `npm run lint` | ESLint (`src` and `server`) |

CI (`.github/workflows/ci.yml`): `npm ci`, tests, `tsc --noEmit`, lint.  
A tag `v*` (for example `v1.0.1`) builds Mac, Windows, and Linux and publishes a GitHub Release. Details: [desktop/README.md](desktop/README.md). Prompt Studio internals: [docs/prompt-studio.md](docs/prompt-studio.md).
