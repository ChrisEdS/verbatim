import { describe, expect, it } from 'vitest';
import { KLARTEXT_PROMPT_CONTENT, klartextLibraryPrompt } from '../data/klartextLibraryPrompt';
import { DEFAULT_WRITER_DRAFT } from './promptStudio';
import {
  createPromptFromWriter,
  createPromptRecord,
  diffLines,
  duplicatePromptRecord,
  filterPrompts,
  normalizeStoredPrompts,
  rollbackPromptRecord,
  updatePromptRecord,
  versionsForPrompt
} from './promptLibrary';

describe('promptLibrary', () => {
  it('keeps a raw library that cannot be normalized instead of treating it as empty', () => {
    const parsed = normalizeStoredPrompts({
      schemaVersion: 1,
      prompts: [{ title: 'still stored' } as never]
    });
    expect(parsed.rawCount).toBe(1);
    expect(parsed.prompts).toEqual([]);
  });

  it('creates an immutable first version', () => {
    const { prompt, version } = createPromptRecord({
      title: 'Recap',
      content: 'Summarize {{meeting}}',
      tags: ['work'],
      category: 'Meetings'
    });
    expect(prompt.currentVersionId).toBe(version.id);
    expect(version.version).toBe(1);
    expect(version.content).toContain('{{meeting}}');
    expect(prompt.variables.map(item => item.name)).toEqual(['meeting']);
    expect(prompt.labels.draft).toBe(version.id);
  });

  it('appends a new version on update and keeps the old snapshot', () => {
    const created = createPromptRecord({ title: 'A', content: 'one' });
    const updated = updatePromptRecord(
      created.prompt,
      [created.version],
      { content: 'two', title: 'B' },
      'Wording'
    );
    expect(updated.version.version).toBe(2);
    expect(updated.prompt.content).toBe('two');
    expect(created.version.content).toBe('one');
    expect(updated.prompt.currentVersionId).not.toBe(created.version.id);
  });

  it('rollback writes a new version with the old content', () => {
    const v1 = createPromptRecord({ title: 'A', content: 'one' });
    const v2 = updatePromptRecord(v1.prompt, [v1.version], { content: 'two' }, 'change');
    const rolled = rollbackPromptRecord(v2.prompt, [v2.version, v1.version], v1.version.id);
    expect(rolled.prompt.content).toBe('one');
    expect(rolled.version.version).toBe(3);
    expect(rolled.version.changeNote).toMatch(/Rollback/);
  });

  it('duplicates without sharing ids', () => {
    const original = createPromptRecord({ title: 'A', content: 'hello {{x}}' });
    const copy = duplicatePromptRecord(original.prompt);
    expect(copy.prompt.id).not.toBe(original.prompt.id);
    expect(copy.prompt.title).toContain('Kopie');
    expect(copy.prompt.content).toBe(original.prompt.content);
  });

  it('filters by query, tag, favorite, and technique', () => {
    const a = createPromptRecord({
      title: 'Sales mail',
      content: 'Write {{pitch}}',
      tags: ['sales'],
      technique: 'few-shot'
    }).prompt;
    const b = {
      ...createPromptRecord({ title: 'Legal', content: 'Check {{clause}}', tags: ['legal'] }).prompt,
      favorite: true
    };
    expect(filterPrompts([a, b], { ...emptyFilter(), query: 'pitch' }).map(item => item.title)).toEqual(['Sales mail']);
    expect(filterPrompts([a, b], { ...emptyFilter(), tag: 'legal' })).toHaveLength(1);
    expect(filterPrompts([a, b], { ...emptyFilter(), favoritesOnly: true })[0].title).toBe('Legal');
    expect(filterPrompts([a, b], { ...emptyFilter(), technique: 'few-shot' })[0].title).toBe('Sales mail');
  });

  it('diffs two versions line by line', () => {
    const diff = diffLines('alpha\nbeta', 'alpha\ngamma');
    expect(diff).toEqual([
      { type: 'eq', text: 'alpha' },
      { type: 'del', text: 'beta' },
      { type: 'add', text: 'gamma' }
    ]);
  });

  it('saves a writer result into a library record', () => {
    const created = createPromptFromWriter({
      ...DEFAULT_WRITER_DRAFT,
      task: 'Meeting notes',
      result: {
        prompt: 'Rolle: Protokollant\nAufgabe: {{notes}}',
        techniques: [{ id: 'zero-shot', reason: 'Einfach' }],
        variables: [{ name: 'notes' }],
        assumptions: [],
        weaknesses: []
      }
    });
    expect(created.prompt.category).toBe('Writer');
    expect(created.prompt.content).toContain('{{notes}}');
  });

  it('ships the Klartext system prompt with levels 1-3 and variables', () => {
    const seed = klartextLibraryPrompt('2026-01-01T00:00:00.000Z');
    expect(seed.category).toBe('Systemvorlage');
    expect(KLARTEXT_PROMPT_CONTENT).toContain('Stufe {{level}}');
    expect(KLARTEXT_PROMPT_CONTENT).toContain('Stufe 1');
    expect(KLARTEXT_PROMPT_CONTENT).toContain('Stufe 2');
    expect(KLARTEXT_PROMPT_CONTENT).toContain('Stufe 3');
    expect(seed.variables.map(item => item.name)).toEqual(['text', 'level', 'tone', 'audience', 'context']);
  });

  it('sorts versions newest first', () => {
    const created = createPromptRecord({ title: 'A', content: 'one' });
    const updated = updatePromptRecord(created.prompt, [created.version], { content: 'two' }, 'x');
    const list = versionsForPrompt([created.version, updated.version], created.prompt.id);
    expect(list.map(item => item.version)).toEqual([2, 1]);
  });
});

function emptyFilter() {
  return {
    query: '',
    category: '',
    tag: '',
    technique: '',
    model: '',
    language: '',
    favoritesOnly: false
  };
}
