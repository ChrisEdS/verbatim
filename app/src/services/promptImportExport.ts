import { LibraryPrompt, PromptVersion } from '../types';
import { StarterPrompt } from '../data/starterPacks';
import { createPromptRecord, NewPromptInput, updatePromptRecord } from './promptLibrary';

export function contentFingerprint(content: string): string {
  return content.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function findDuplicate(existing: LibraryPrompt[], content: string): LibraryPrompt | undefined {
  const finger = contentFingerprint(content);
  if (!finger) return undefined;
  return existing.find(item => contentFingerprint(item.content) === finger);
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function exportPromptsCsv(prompts: LibraryPrompt[]): string {
  const rows = ['act,prompt', ...prompts.map(item => `${csvEscape(item.title)},${csvEscape(item.content)}`)];
  return `${rows.join('\n')}\n`;
}

export function exportPromptsJson(prompts: LibraryPrompt[]): string {
  return `${JSON.stringify({ schemaVersion: 1, prompts }, null, 2)}\n`;
}

export function exportPromptsMarkdown(prompts: LibraryPrompt[]): string {
  const parts = prompts.map(item => {
    const lines = [`# ${item.title || 'Untitled'}`, ''];
    if (item.description) lines.push(item.description, '');
    if (item.licenseNote) lines.push(`_Source / license: ${item.licenseNote}_`, '');
    lines.push('```', item.content.trim(), '```', '');
    return lines.join('\n');
  });
  return `${parts.join('\n')}\n`;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out;
}

export function parsePromptsCsv(text: string): NewPromptInput[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
  if (!lines.length) return [];
  const header = splitCsvLine(lines[0]).map(item => item.trim().toLowerCase());
  const actIdx = header.indexOf('act');
  const promptIdx = header.indexOf('prompt');
  const start = actIdx >= 0 && promptIdx >= 0 ? 1 : 0;
  const titleAt = start === 1 ? actIdx : 0;
  const bodyAt = start === 1 ? promptIdx : 1;
  const items: NewPromptInput[] = [];
  for (const line of lines.slice(start)) {
    const cols = splitCsvLine(line);
    const title = (cols[titleAt] || '').trim();
    const content = (cols[bodyAt] || '').trim();
    if (!title && !content) continue;
    items.push({
      title: title || 'Imported prompt',
      content,
      source: 'import',
      licenseNote: 'Imported CSV (act/prompt)',
      category: 'Import'
    });
  }
  return items;
}

export function parsePromptsJson(text: string): NewPromptInput[] {
  const parsed = JSON.parse(text) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { prompts?: unknown }).prompts)
      ? (parsed as { prompts: unknown[] }).prompts
      : [];
  const items: NewPromptInput[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const title = String(row.title || row.act || '').trim();
    const content = String(row.content || row.prompt || '').trim();
    if (!title && !content) continue;
    items.push({
      title: title || 'Imported prompt',
      description: typeof row.description === 'string' ? row.description : '',
      content,
      tags: Array.isArray(row.tags) ? row.tags.map(tag => String(tag)) : [],
      category: typeof row.category === 'string' ? row.category : 'Import',
      language: row.language === 'en' ? 'en' : 'de',
      targetModel: typeof row.targetModel === 'string' ? row.targetModel : '',
      source: 'import',
      licenseNote: typeof row.licenseNote === 'string' ? row.licenseNote : 'Imported JSON'
    });
  }
  return items;
}

export function parsePromptsMarkdown(text: string): NewPromptInput[] {
  const chunks = text.split(/^# /m).map(item => item.trim()).filter(Boolean);
  return chunks.map(chunk => {
    const [first, ...rest] = chunk.split('\n');
    const body = rest.join('\n').replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();
    return {
      title: first.trim() || 'Imported prompt',
      content: body,
      source: 'import' as const,
      licenseNote: 'Imported Markdown',
      category: 'Import'
    };
  });
}

export function parseImportFile(filename: string, text: string): NewPromptInput[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.json')) return parsePromptsJson(text);
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return parsePromptsMarkdown(text);
  return parsePromptsCsv(text);
}

export function starterToInput(item: StarterPrompt): NewPromptInput {
  return {
    title: item.title,
    content: item.content,
    tags: item.tags || [],
    category: item.category || 'Starter',
    source: 'import',
    licenseNote: `${item.licenseNote} (${item.sourceUrl})`
  };
}

export type DuplicateMode = 'skip' | 'overwrite';

export function applyImport(
  existing: LibraryPrompt[],
  versions: PromptVersion[],
  incoming: NewPromptInput[],
  mode: DuplicateMode
): {
  prompts: LibraryPrompt[];
  versions: PromptVersion[];
  added: number;
  skipped: number;
  overwritten: number;
} {
  const prompts = [...existing];
  const nextVersions = [...versions];
  let added = 0;
  let skipped = 0;
  let overwritten = 0;
  for (const item of incoming) {
    const dup = findDuplicate(prompts, item.content);
    if (dup) {
      if (mode === 'skip') {
        skipped += 1;
        continue;
      }
      const updated = updatePromptRecord(
        dup,
        nextVersions,
        {
          title: item.title || dup.title,
          content: item.content,
          licenseNote: item.licenseNote || dup.licenseNote,
          source: 'import'
        },
        'Import überschrieben'
      );
      const index = prompts.findIndex(row => row.id === dup.id);
      if (index >= 0) prompts[index] = updated.prompt;
      nextVersions.unshift(updated.version);
      overwritten += 1;
      continue;
    }
    const created = createPromptRecord(item);
    prompts.unshift(created.prompt);
    nextVersions.unshift(created.version);
    added += 1;
  }
  return { prompts, versions: nextVersions, added, skipped, overwritten };
}
