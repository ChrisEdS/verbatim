# Verbatim

![Verbatim](app/public/logo.svg)

Local web app for meeting recordings, Gemini transcription, speaker separation, and action items.

Repo: [github.com/ChrisEdS/verbatim](https://github.com/ChrisEdS/verbatim)  
The app lives in `app/` (React 18, TypeScript, Vite).

## Features

- Live recording (microphone) and transcript import
- Transcript with speaker separation, summary, topics, decisions, risks, and to-dos
- Dictation home including dictionary, snippets, writing style, and scratchpad
- Export: Markdown, print/PDF, email draft (`mailto:`), calendar (`.ics`)
- Optional: Trello board from to-dos (your own API key/token)
- Salesforce: local note to copy — **no** Salesforce integration
- UI in German/English, dark/light
- Prompt Studio: write structured prompts, keep a local versioned library, run a playground, and score variants

AI runs through the **provider you choose in Settings**: local Gemini CLI, a Gemini API key, OpenAI, Anthropic, or a local OpenAI-compatible model (Ollama / LM Studio). Keys stay in the browser `localStorage` and are not committed to the repo.


## Prompt Studio

See [docs/prompt-studio.md](docs/prompt-studio.md) for Writer, Library, Tests, storage keys, licenses, and open points.

## Screenshots

Screenshots show fictional demo content; the app itself starts empty.

![Dashboard with sample meeting cards, metrics, and search](docs/screenshots/dashboard.png)

![Call detail with AI summary, topics, and decisions](docs/screenshots/call-detail.png)

![Dictation home with greeting, stats, and voice profile](docs/screenshots/dictation.png)

![New Call modal for live recording or transcript import](docs/screenshots/new-call.png)

## Prerequisites

- [Node.js](https://nodejs.org/) 20 (CI uses Node 20)
- Optional for Gemini without an API key: [Gemini CLI](https://github.com/google-gemini/gemini-cli) on your PATH, signed in (`gemini auth login` or `gcloud auth application-default login`)
- Optional: your own OpenAI or Anthropic API key, or a local OpenAI-compatible server (default `http://127.0.0.1:11434/v1`)

## Quick start

In the cloned repo:

```bash
cd app
npm install
npm run dev
```

Then open **http://127.0.0.1:3000** (Vite host `127.0.0.1`, port `3000`).

Without `npm run dev` or `npm run preview`, the local bridges (`/api/gemini`, `/api/llm`) are missing. A plain static server on `dist/` is not enough for Gemini CLI, Anthropic, or a local model.

Mac, Windows, and Linux builds are on [GitHub Releases](https://github.com/ChrisEdS/verbatim/releases). The desktop app serves the UI and the local API bridges at **http://127.0.0.1:4318**.

An unsigned Mac download sometimes needs this once:

```bash
xattr -dr com.apple.quarantine /Applications/Verbatim.app
```

Tag `v*` (for example `v1.0.0`) to build and publish via `.github/workflows/desktop.yml`. Details: [desktop/README.md](desktop/README.md).

### Desktop starter (dev)

- **macOS:** `app/Start-Verbatim.command` (double-click) starts `npm run dev` and opens the browser.
- **Windows:** `app/Start-Verbatim.bat`
- **Electron from the repo:** `cd desktop && npm start`

If macOS blocks the script: right-click → Open, or choose “Open Anyway” in Privacy & Security.

## Scripts (`app/`)

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server + Gemini CLI and LLM proxy |
| `npm run build` | TypeScript check + production bundle (`app/dist`) |
| `npm run preview` | Built bundle on port 3000 **with** CLI and LLM proxy |
| `npm test` | Vitest |
| `npm run lint` | ESLint (`src` and `server`) |

CI (`.github/workflows/ci.yml`): `npm ci`, tests, `tsc --noEmit`, lint.  
Desktop releases (`.github/workflows/desktop.yml`): tag `v*` builds Mac, Windows, and Linux and publishes a GitHub Release.

## Privacy

- **Consent before the microphone:** Live recording and dictation start only after a confirmed checkbox. Recording non-public conversations without consent can be a criminal offence under **§ 201 StGB**. A global consent flag can be stored in Settings.
- **Local:** Call metadata and transcripts in `localStorage`; **audio in IndexedDB**. Prompt Studio prompts, versions, and test cases are also local (`call_summarizer_prompt_*`). Both are unencrypted in the browser, not in a cloud belonging to this repo. Prompt Studio does not attach call recordings or transcripts.
- **Chosen AI provider:** Audio and/or transcripts are sent to Gemini (CLI or API), OpenAI, Anthropic, or your local model, depending on Settings. Anthropic and local models analyze text only (paste a transcript, or use Gemini/OpenAI for recordings). There is **no** technical guarantee that a cloud provider will not use the data for model training — see their terms.
- **Recording limit:** about **100 MB** per live recording (browser/Base64 path).
- **Deletion:** individual calls or all local data in Settings; optionally remove audio after transcription.
- API keys stay local and are not encrypted.
