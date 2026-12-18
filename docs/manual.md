# Verbatim manual

Verbatim is a local-first app for meeting recordings, transcription, summaries, and to-dos. Dictation, Plain style, and Prompt Studio use the same Settings and the same AI provider.

The UI is English or German (sidebar **EN** / **DE**). This manual uses the English labels.

## Install and open

### Desktop app

1. Download the build for your OS from [GitHub Releases](https://github.com/ChrisEdS/verbatim/releases).
2. Open Verbatim. It serves the UI and the local AI bridges at **http://127.0.0.1:4318**.
3. On an unsigned Mac install, run this once if Gatekeeper blocks the app:

```bash
xattr -dr com.apple.quarantine /Applications/Verbatim.app
```

Windows may show SmartScreen. Linux AppImage starts directly.

Check for updates in **Settings** → **App & updates**. Unsigned Mac builds point you at GitHub Releases instead of in-app installers.

### From the repo (browser)

Need [Node.js](https://nodejs.org/) 20.

```bash
cd app
npm install
npm run dev
```

Open **http://127.0.0.1:3000**. Do not serve `dist/` with a plain static server — Gemini CLI, Anthropic, and local models need the Vite proxy.

macOS: `app/Start-Verbatim.command`. Windows: `app/Start-Verbatim.bat`. From the repo, `cd desktop && npm start` opens the Electron window.

## Choose an AI provider

Open **Settings**. Under **Preferred AI provider**:

| Provider | What you need | Audio |
| --- | --- | --- |
| **Google Gemini CLI** (default) | [Gemini CLI](https://github.com/google-gemini/gemini-cli) on your PATH, signed in (`gemini auth login` or `gcloud auth application-default login`) | Yes |
| **Google Gemini API** | Gemini API key | Yes |
| **OpenAI** | OpenAI API key (Whisper for audio, chat model for text) | Yes |
| **Anthropic** | Anthropic API key | No — paste a transcript |
| **Local model (Ollama / LM Studio)** | OpenAI-compatible URL, default `http://127.0.0.1:11434/v1` | No — paste a transcript |

The New Call dialog shows **Gemini CLI**, **OpenAI**, and so on when the provider is ready, or **AI provider not ready**. Keys stay in this browser (or desktop window) and are not encrypted.

Optional: Trello API key and never-expiring token in Settings. Each call’s to-dos can become one Trello board with a card per task.

Save with **Save Settings**.

## Record a call

1. Click **New Call** (desktop: **Cmd/Ctrl+N**).
2. Choose **Live Recording** or **Import Transcript**.
3. Confirm the consent checkbox. **Start Recording** stays disabled until you do. The app remembers that on this device. Recording non-public conversations without consent can be a criminal offence under **§ 201 StGB**.
4. Fill in **Meeting Title**, **Participants**, **Call Language**, and **Meeting Template (AI Analysis Focus)** (standard, sales, technical, or 1:1).
5. Optionally tick **Automatically delete audio after transcription**.

**Live Recording.** Click **Start Recording**. Speak; a live transcript and **My thoughts** appear while you talk. You can **Pause**, **Continue in background**, or **Stop Recording**. Then click **Start Transcription & AI Analysis**. Gemini or OpenAI receive the audio; Anthropic and local models cannot transcribe — import a transcript instead. Live recordings are limited to about **100 MB**.

**Import Transcript.** Paste or upload **TXT, VTT, SRT, or JSON**, then start analysis.

If the app restarts during a recording, a banner offers **Open recording** or **Discard**.

## After the call

Open the call from **Calls**. Tabs:

- **My thoughts** — private notes. The AI may use them for the summary; it never rewrites this tab.
- **Summary** — executive summary, key topics, decisions, open questions, next steps. Click to edit. **Update summary** regenerates the summary and to-dos; thoughts stay. **Strip AI style** rewrites wording without changing facts.
- **Transcript** — click a segment to jump in the audio when audio is still stored.
- **To-Dos** — tasks from the call, plus ones you add. The **To-Dos** sidebar lists every open item (list or board).

Share and export from the call toolbar: **Copy note**, **Email** (`mailto:` draft), **Markdown**, **PDF** (print dialog), **.ics**. **Trello** needs the Settings keys. **Salesforce** is a local CRM note to copy — there is no Salesforce login.

**Note** in the sidebar creates a call-style note without recording.

Delete a call from **Calls**. There is no “wipe everything” button in Settings.

## Dictation

**Home** is dictation, not the call list.

- Click **Start**, or hold **Fn** or **Ctrl+Shift+Space** (push-to-talk). Some keyboards never send Fn as a key; use **Ctrl+Shift+Space**.
- **Dictionary** — preferred spellings and misspelling fixes.
- **Snippets** — say a cue, insert saved text. Use a distinctive cue, not a word like “thanks”.
- **Style** — tone and how much cleanup each dictation gets.
- **Scratchpad** — type or dictate into a note, then **Clean up** or **Strip AI style**.

## Plain style

Sidebar **Plain style**. Paste text that sounds like a model wrote it, pick a level (light / medium / radical), and **Rewrite**. Facts, names, and numbers stay. You can open TXT, Markdown, HTML, Word, OpenDocument, or RTF.

The same rewrite is available on a call summary and in Scratchpad.

## Prompt Studio

Sidebar **Prompt Studio**: **Writer** → **Library** → **Tests**. Prompts stay on this device. Call recordings and transcripts are **not** attached.

1. Describe the task. **Target model** is who the finished prompt is *for*, not the model that writes it.
2. Click **Generate prompt**, then **Save to library**.
3. Open **Playground**, fill `{{variables}}`, and **Run**.

Starter packs are optional and show a license before import. Details: [prompt-studio.md](prompt-studio.md).

## Privacy and storage

- Calls: metadata and transcripts in `localStorage`; audio in IndexedDB. Unencrypted.
- Prompt Studio: local keys `call_summarizer_prompt_*`.
- Audio and/or transcripts go to the provider you selected. Cloud providers’ training terms apply; this repo cannot guarantee otherwise.
- API keys stay local and are not encrypted.

## Keyboard shortcuts

**Desktop app**

| Shortcut | Action |
| --- | --- |
| Cmd/Ctrl+N | New Call |
| Cmd/Ctrl+D | Calls |
| Cmd/Ctrl+T | To-Dos |
| Cmd/Ctrl+, | Settings |
| Cmd/Ctrl+P | Print / save as PDF |

On **Calls**, Cmd/Ctrl+K focuses search (desktop and browser).

**Prompt Studio** (while that tab is open): Cmd/Ctrl+S save, Cmd/Ctrl+Enter generate or run, Cmd/Ctrl+Shift+C copy.

**Dictation:** hold Fn or Ctrl+Shift+Space.

## If something fails

**AI provider not ready** in New Call — open Settings, pick a provider, and save. For Gemini CLI, the status should read **Gemini CLI active**. If it says **CLI not reachable**, install the CLI, put `gemini` on your PATH, and sign in. Finder-launched desktop apps often miss Homebrew’s PATH; sign in once in a terminal, then reopen Verbatim.

**This provider cannot transcribe audio** — switch to Gemini or OpenAI, or use **Import Transcript**.

**Microphone capture stays disabled until consent is confirmed** — tick the consent checkbox.

**Maximum 100 MB per file** — stop earlier, or analyze from the live transcript / an imported transcript.

**Generating prompt… never finishes** — wait for the first request to return (calls are queued). Writer on Gemini CLI uses the fast default model; **Target model** does not change that.

**Unsigned Mac app will not open** — run the `xattr` command in [Install and open](#install-and-open).
