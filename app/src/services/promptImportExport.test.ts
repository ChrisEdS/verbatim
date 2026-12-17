import { describe, expect, it } from 'vitest';
import { createPromptRecord } from './promptLibrary';
import {
  applyImport,
  contentFingerprint,
  exportPromptsCsv,
  findDuplicate,
  parsePromptsCsv,
  parsePromptsJson,
  parsePromptsMarkdown,
  starterToInput
} from './promptImportExport';

describe('promptImportExport', () => {
  it('parses prompts.chat CSV columns act/prompt including quotes', () => {
    const items = parsePromptsCsv('act,prompt\n"Linux Terminal","Be a terminal. Use {{command}}."\nTranslator,Fix {{text}}');
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('Linux Terminal');
    expect(items[0].content).toContain('{{command}}');
    expect(items[0].source).toBe('import');
  });

  it('round-trips JSON and detects duplicate fingerprints', () => {
    const created = createPromptRecord({ title: 'A', content: 'Hello   world' });
    const parsed = parsePromptsJson(JSON.stringify({ schemaVersion: 1, prompts: [created.prompt] }));
    expect(parsed[0].content).toContain('Hello');
    expect(contentFingerprint('Hello   world')).toBe(contentFingerprint('hello world'));
    expect(findDuplicate([created.prompt], 'hello world')?.id).toBe(created.prompt.id);
  });

  it('parses markdown headings as titles', () => {
    const items = parsePromptsMarkdown('# Guide\n\nVisit {{city}}\n');
    expect(items[0].title).toBe('Guide');
    expect(items[0].content).toContain('{{city}}');
  });

  it('skips duplicates on import and exports CSV headers', () => {
    const existing = [createPromptRecord({ title: 'A', content: 'same text' }).prompt];
    const result = applyImport(existing, [], [{ title: 'B', content: 'same text', source: 'import' }], 'skip');
    expect(result.added).toBe(0);
    expect(result.skipped).toBe(1);
    const csv = exportPromptsCsv(existing);
    expect(csv.startsWith('act,prompt')).toBe(true);
  });

  it('keeps starter pack license notes', () => {
    const input = starterToInput({
      id: 'x',
      title: 'Frame',
      content: 'Role: {{role}}',
      license: 'gpl-3.0',
      sourceUrl: 'https://github.com/ai-boost/awesome-prompts',
      licenseNote: 'GPL-3.0'
    });
    expect(input.licenseNote).toContain('GPL-3.0');
    expect(input.licenseNote).toContain('awesome-prompts');
  });
});
