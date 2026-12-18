import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WRITER_DRAFT } from './promptStudio';
import {
  buildWriterUserPayload,
  extractVariables,
  parseWriterResult,
  runPromptWriter,
  WRITER_SYSTEM_PROMPT
} from './promptWriter';

describe('promptWriter', () => {
  it('extracts {{variable}} names in order without duplicates', () => {
    expect(extractVariables('Hello {{name}}, use {{topic}} and {{name}}.')).toEqual(['name', 'topic']);
    expect(extractVariables('none')).toEqual([]);
  });

  it('builds a write payload that forbids invented facts and transcripts', () => {
    const payload = buildWriterUserPayload({
      ...DEFAULT_WRITER_DRAFT,
      task: 'Write a meeting recap',
      tone: 'sachlich',
      outputFormat: 'Markdown'
    });
    expect(payload).toContain('MODE: Write a new prompt.');
    expect(payload).toContain('Write a meeting recap');
    expect(payload).toContain('TONE: sachlich');
    expect(payload).toContain('OUTPUT FORMAT: Markdown');
    expect(payload).toMatch(/Invent no facts|Erfinde keine Fakten/i);
    expect(payload).not.toContain('transcript');
    expect(payload).toContain('Return ONLY JSON');
  });

  it('builds an improve payload with the existing prompt', () => {
    const payload = buildWriterUserPayload({
      ...DEFAULT_WRITER_DRAFT,
      mode: 'improve',
      task: 'Make it stricter',
      existingPrompt: 'You are a helper.',
      technique: 'few-shot'
    });
    expect(payload).toContain('MODE: Improve an existing prompt.');
    expect(payload).toContain('You are a helper.');
    expect(payload).toContain('REQUESTED TECHNIQUE: few-shot');
  });

  it('parses writer JSON and fills variables found in the prompt', () => {
    const result = parseWriterResult({
      prompt: 'Role: editor\nTask: rewrite {{text}} for {{audience}}',
      techniques: [{ id: 'zero-shot', reason: 'Clear rewrite task.' }],
      variables: [{ name: 'text', description: 'Source text' }],
      assumptions: ['German output'],
      weaknesses: []
    });
    expect(result.prompt).toContain('{{text}}');
    expect(result.variables.map(item => item.name)).toEqual(['text', 'audience']);
    expect(result.variables[0].description).toBe('Source text');
    expect(result.techniques[0].id).toBe('zero-shot');
  });

  it('rejects empty prompts and ignores invalid technique ids', () => {
    expect(() => parseWriterResult({ prompt: '  ' })).toThrow(/keinen Prompt/);
    const result = parseWriterResult({
      prompt: 'Do the task.',
      techniques: [{ id: 'auto', reason: 'nope' }, { id: 'chain-of-thought', reason: 'Needs reasoning.' }]
    });
    expect(result.techniques).toEqual([{ id: 'chain-of-thought', reason: 'Needs reasoning.' }]);
  });

  it('keeps the system prompt contract', () => {
    expect(WRITER_SYSTEM_PROMPT).toContain('Zero-Shot vor Few-Shot vor Chain-of-Thought vor Chaining');
    expect(WRITER_SYSTEM_PROMPT).toContain('Self-Consistency');
  });
});

describe('runPromptWriter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the system prompt separately from the user task and parses JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        json: {
          prompt: 'Rolle: Lektor\nAufgabe: {{text}} kürzen',
          techniques: [{ id: 'zero-shot', reason: 'Eine klare Kürzung.' }],
          variables: [{ name: 'text', description: 'Ausgangstext' }],
          assumptions: ['Deutsch'],
          weaknesses: []
        }
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, usage } = await runPromptWriter({
      draft: { ...DEFAULT_WRITER_DRAFT, task: 'Texte kürzen' },
      apiKey: '',
      model: 'gemini-3.1-flash-lite'
    });

    expect(result.prompt).toContain('{{text}}');
    expect(result.variables[0].name).toBe('text');
    expect(usage.totalTokens).toBeGreaterThan(0);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.prompt).toContain('SYSTEM INSTRUCTIONS');
    expect(body.prompt).toContain('Texte kürzen');
    expect(body.prompt).not.toMatch(/AIza/);
  });

  it('writes with Flash Lite when Gemini CLI would otherwise think for a minute', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        json: {
          prompt: 'Rolle: Lektor',
          techniques: [{ id: 'zero-shot', reason: 'Klar.' }],
          variables: [],
          assumptions: [],
          weaknesses: []
        }
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    await runPromptWriter({
      draft: { ...DEFAULT_WRITER_DRAFT, task: 'Texte kürzen', targetModel: 'gemini-3.8-flash' },
      appSettings: { aiProvider: 'gemini-cli', geminiModel: 'gemini-3.8-flash' } as never,
      model: 'gemini-3.8-flash'
    });

    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.model).toBe('gemini-3.1-flash-lite');
  });

  it('requires a task before calling the model', async () => {
    await expect(runPromptWriter({ draft: DEFAULT_WRITER_DRAFT })).rejects.toThrow('needTask');
  });
});
