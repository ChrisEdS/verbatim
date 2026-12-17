import { describe, expect, it } from 'vitest';
import { WRITER_SYSTEM_PROMPT } from '../data/writerSystemPrompt';
import {
  DEFAULT_PROMPT_STUDIO_SETTINGS,
  DEFAULT_TOKEN_LIMIT,
  DEFAULT_WRITER_DRAFT,
  isPromptStudioTab,
  isPromptTechnique,
  PROMPT_STUDIO_SCHEMA_VERSION,
  PROMPT_TECHNIQUES
} from './promptStudio';

describe('prompt studio foundation', () => {
  it('asks for structured sections, simplest-first techniques, and no invented facts', () => {
    expect(WRITER_SYSTEM_PROMPT).toContain('Rolle');
    expect(WRITER_SYSTEM_PROMPT).toContain('Kontext');
    expect(WRITER_SYSTEM_PROMPT).toContain('Aufgabe');
    expect(WRITER_SYSTEM_PROMPT).toContain('Einschränkungen');
    expect(WRITER_SYSTEM_PROMPT).toContain('Variablen');
    expect(WRITER_SYSTEM_PROMPT).toContain('Ausgabeformat');
    expect(WRITER_SYSTEM_PROMPT).toContain('Beispiele');
    expect(WRITER_SYSTEM_PROMPT).toContain('Qualitätskriterien');
    expect(WRITER_SYSTEM_PROMPT).toContain('Zero-Shot vor Few-Shot vor Chain-of-Thought vor Chaining');
    expect(WRITER_SYSTEM_PROMPT).toContain('Erfinde keine Fakten');
    expect(WRITER_SYSTEM_PROMPT).toContain('{{variable}}');
  });

  it('defaults to local storage settings', () => {
    expect(PROMPT_STUDIO_SCHEMA_VERSION).toBe(1);
    expect(DEFAULT_PROMPT_STUDIO_SETTINGS.starterPacksEnabled).toBe(true);
    expect(DEFAULT_PROMPT_STUDIO_SETTINGS.tokenLimitPerRun).toBe(DEFAULT_TOKEN_LIMIT);
    expect(DEFAULT_WRITER_DRAFT.mode).toBe('write');
    expect(DEFAULT_WRITER_DRAFT.technique).toBe('auto');
  });

  it('recognizes techniques and tabs', () => {
    expect(PROMPT_TECHNIQUES).toEqual([
      'zero-shot',
      'few-shot',
      'chain-of-thought',
      'self-consistency',
      'prompt-chaining'
    ]);
    expect(isPromptTechnique('auto')).toBe(true);
    expect(isPromptTechnique('zero-shot')).toBe(true);
    expect(isPromptTechnique('unknown')).toBe(false);
    expect(isPromptStudioTab('library')).toBe(true);
    expect(isPromptStudioTab('playground')).toBe(false);
  });
});
