# Prompt Studio

Sidebar tab **Prompt-Studio** with Writer, Library, and Tests. Prompts stay in `localStorage` (`call_summarizer_prompt_*`). The writer system prompt lives in [`prompts/writer_system.md`](../prompts/writer_system.md).

- **Writer:** Turns a free-text goal into a structured prompt (role, context, task, constraints, `{{variables}}`, output format, examples, quality criteria). Modes: write new / improve. Optional variant test (default 3) with pairwise LLM-judge and ELO (start 1000, K=32), plus token usage.
- **Library:** CRUD, duplicate, favorites, tags/category, full-text search, immutable versions with draft/production labels, rollback, line diff. Playground fills variables and runs the prompt through the AI provider selected in Settings. Export/import JSON, CSV (`act,prompt` like prompts.chat), and Markdown. Starter packs are optional: a CC0 subset from prompts.chat and a GPL-3.0 subset from ai-boost/awesome-prompts — preview, select, and confirm the license before import. A bundled **KI-Stil entfernen** example (Klartext levels 1–3) is seeded on first use.
- **Tests:** Store cases, run them against a prompt, enforce a token limit per run (default 50_000).

Keyboard (while the tab is open): `Mod+S` save, `Mod+Enter` run, `Mod+Shift+C` copy. Execution uses the same AI provider as the rest of the app. Call recordings and transcripts are **not** attached. Sync/tracing is a local adapter (`app/src/services/promptSync.ts`); there is no Langfuse cloud dependency.

**Open points:** GPL subset vs missing repo LICENSE; CLI token counts are often estimated; Langfuse credentials are not wired.

The desktop app serves the UI and the local AI bridges at **http://127.0.0.1:4318**. Everyday use: [manual.md](manual.md).
