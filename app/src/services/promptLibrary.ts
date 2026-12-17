import {
  LibraryPrompt,
  PromptLabels,
  PromptSource,
  PromptTechnique,
  PromptTestCase,
  PromptVariable,
  PromptVersion,
  PromptWriterDraft,
  UiLanguage
} from '../types';
import { klartextLibraryPrompt, KLARTEXT_PROMPT_ID } from '../data/klartextLibraryPrompt';
import { newId } from './dictation';
import { extractVariables } from './promptWriter';
import { isPromptTechnique, PROMPT_LIBRARY_KEY, PROMPT_TESTS_KEY, PROMPT_VERSIONS_KEY } from './promptStudio';
import { loadJson, saveJson } from './storage';

export const LIBRARY_SCHEMA_VERSION = 1 as const;

interface LibraryStore {
  schemaVersion: typeof LIBRARY_SCHEMA_VERSION;
  prompts: LibraryPrompt[];
}

interface VersionStore {
  schemaVersion: typeof LIBRARY_SCHEMA_VERSION;
  versions: PromptVersion[];
}

interface TestStore {
  schemaVersion: typeof LIBRARY_SCHEMA_VERSION;
  tests: PromptTestCase[];
}

export interface PromptLibraryFilter {
  query: string;
  category: string;
  tag: string;
  technique: string;
  model: string;
  language: string;
  favoritesOnly: boolean;
}

export const EMPTY_LIBRARY_FILTER: PromptLibraryFilter = {
  query: '',
  category: '',
  tag: '',
  technique: '',
  model: '',
  language: '',
  favoritesOnly: false
};

export type DiffLine = { type: 'eq' | 'add' | 'del'; text: string };

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => String(item).trim()).filter(Boolean);
}

function normalizePrompt(raw: Partial<LibraryPrompt>, fallbackNow: string): LibraryPrompt | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  const content = typeof raw.content === 'string' ? raw.content : '';
  const variables = Array.isArray(raw.variables)
    ? raw.variables
        .filter((item): item is PromptVariable => Boolean(item && typeof item.name === 'string'))
        .map(item => ({ name: item.name.trim(), description: item.description }))
        .filter(item => item.name)
    : [];
  const language: UiLanguage = raw.language === 'en' ? 'en' : 'de';
  const source: PromptSource = raw.source === 'import' ? 'import' : 'own';
  const technique: PromptTechnique = isPromptTechnique(raw.technique) ? raw.technique : 'zero-shot';
  return {
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    content,
    variables: variables.length ? variables : extractVariables(content).map(name => ({ name })),
    tags: asStringList(raw.tags),
    category: typeof raw.category === 'string' ? raw.category : '',
    language,
    targetModel: typeof raw.targetModel === 'string' ? raw.targetModel : '',
    technique,
    source,
    licenseNote: typeof raw.licenseNote === 'string' ? raw.licenseNote : '',
    favorite: raw.favorite === true,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : fallbackNow,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallbackNow,
    currentVersionId: typeof raw.currentVersionId === 'string' ? raw.currentVersionId : '',
    labels: {
      production: raw.labels?.production,
      draft: raw.labels?.draft
    }
  };
}

function versionFromPrompt(
  prompt: LibraryPrompt,
  version: number,
  changeNote: string,
  versionId = newId('pver')
): PromptVersion {
  return {
    id: versionId,
    promptId: prompt.id,
    version,
    title: prompt.title,
    description: prompt.description,
    content: prompt.content,
    variables: prompt.variables,
    tags: prompt.tags,
    category: prompt.category,
    language: prompt.language,
    targetModel: prompt.targetModel,
    technique: prompt.technique,
    changeNote,
    createdAt: prompt.updatedAt
  };
}

function applyVersionSnapshot(prompt: LibraryPrompt, version: PromptVersion, now: string): LibraryPrompt {
  return {
    ...prompt,
    title: version.title,
    description: version.description,
    content: version.content,
    variables: version.variables,
    tags: version.tags,
    category: version.category,
    language: version.language,
    targetModel: version.targetModel,
    technique: version.technique,
    updatedAt: now,
    currentVersionId: version.id
  };
}

export function normalizeStoredPrompts(
  stored: LibraryStore | LibraryPrompt[] | null,
  now = new Date().toISOString()
): { prompts: LibraryPrompt[]; rawCount: number } {
  const rawList = Array.isArray(stored)
    ? stored
    : stored && Array.isArray(stored.prompts)
      ? stored.prompts
      : [];
  const prompts = rawList
    .map(item => normalizePrompt(item, now))
    .filter((item): item is LibraryPrompt => Boolean(item));
  return { prompts, rawCount: rawList.length };
}

export function loadPromptLibrary(): LibraryPrompt[] {
  const stored = loadJson<LibraryStore | LibraryPrompt[] | null>(PROMPT_LIBRARY_KEY, null);
  const now = new Date().toISOString();
  const { prompts, rawCount } = normalizeStoredPrompts(stored, now);
  if (prompts.length === 0) {
    if (rawCount > 0) {
      console.warn('Prompt library could not be read. Stored entries were left unchanged.');
      return [];
    }
    const seed = klartextLibraryPrompt(now);
    const next = [seed];
    savePromptLibrary(next);
    const versions = loadPromptVersions();
    if (!versions.some(item => item.id === seed.currentVersionId)) {
      savePromptVersions([
        versionFromPrompt(seed, 1, 'Systemvorlage angelegt', seed.currentVersionId),
        ...versions
      ]);
    }
    return next;
  }
  if (!prompts.some(item => item.id === KLARTEXT_PROMPT_ID) && rawCount === 0) {
    return prompts;
  }
  return prompts;
}

export function savePromptLibrary(prompts: LibraryPrompt[]): void {
  saveJson(PROMPT_LIBRARY_KEY, { schemaVersion: LIBRARY_SCHEMA_VERSION, prompts } satisfies LibraryStore);
}

export function loadPromptVersions(): PromptVersion[] {
  const stored = loadJson<VersionStore | PromptVersion[] | null>(PROMPT_VERSIONS_KEY, null);
  const list = Array.isArray(stored) ? stored : stored?.versions || [];
  return list.filter(item => item && typeof item.id === 'string' && typeof item.promptId === 'string');
}

export function savePromptVersions(versions: PromptVersion[]): void {
  saveJson(PROMPT_VERSIONS_KEY, { schemaVersion: LIBRARY_SCHEMA_VERSION, versions } satisfies VersionStore);
}

export function loadPromptTests(): PromptTestCase[] {
  const stored = loadJson<TestStore | PromptTestCase[] | null>(PROMPT_TESTS_KEY, null);
  const list = Array.isArray(stored) ? stored : stored?.tests || [];
  return list.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string');
}

export function savePromptTests(tests: PromptTestCase[]): void {
  saveJson(PROMPT_TESTS_KEY, { schemaVersion: LIBRARY_SCHEMA_VERSION, tests } satisfies TestStore);
}

export interface NewPromptInput {
  title: string;
  description?: string;
  content: string;
  variables?: PromptVariable[];
  tags?: string[];
  category?: string;
  language?: UiLanguage;
  targetModel?: string;
  technique?: PromptTechnique;
  source?: PromptSource;
  licenseNote?: string;
  favorite?: boolean;
  changeNote?: string;
}

export function createPromptRecord(input: NewPromptInput, now = new Date().toISOString()): {
  prompt: LibraryPrompt;
  version: PromptVersion;
} {
  const id = newId('prompt');
  const versionId = newId('pver');
  const content = input.content;
  const prompt: LibraryPrompt = {
    id,
    title: input.title.trim(),
    description: (input.description || '').trim(),
    content,
    variables: input.variables?.length
      ? input.variables
      : extractVariables(content).map(name => ({ name })),
    tags: (input.tags || []).map(tag => tag.trim()).filter(Boolean),
    category: (input.category || '').trim(),
    language: input.language === 'en' ? 'en' : 'de',
    targetModel: (input.targetModel || '').trim(),
    technique: input.technique && isPromptTechnique(input.technique) ? input.technique : 'zero-shot',
    source: input.source === 'import' ? 'import' : 'own',
    licenseNote: (input.licenseNote || '').trim(),
    favorite: input.favorite === true,
    createdAt: now,
    updatedAt: now,
    currentVersionId: versionId,
    labels: { draft: versionId }
  };
  return { prompt, version: versionFromPrompt(prompt, 1, input.changeNote || 'Angelegt', versionId) };
}

export function createPromptFromWriter(draft: PromptWriterDraft, now = new Date().toISOString()) {
  const result = draft.result;
  if (!result) throw new Error('Kein Writer-Ergebnis zum Speichern.');
  const firstLine = result.prompt.trim().split('\n').find(line => line.trim()) || '';
  return createPromptRecord(
    {
      title: draft.task.trim().slice(0, 80) || firstLine.slice(0, 80) || 'Writer-Prompt',
      description: draft.task.trim(),
      content: result.prompt,
      variables: result.variables,
      tags: result.techniques.map(item => item.id),
      category: 'Writer',
      language: 'de',
      targetModel: draft.targetModel,
      technique: result.techniques[0]?.id || 'zero-shot',
      source: 'own',
      changeNote: 'Aus dem Writer gespeichert'
    },
    now
  );
}

export function nextVersionNumber(versions: PromptVersion[], promptId: string): number {
  const current = versions.filter(item => item.promptId === promptId).map(item => item.version);
  return current.length ? Math.max(...current) + 1 : 1;
}

export function updatePromptRecord(
  prompt: LibraryPrompt,
  versions: PromptVersion[],
  patch: Partial<Omit<LibraryPrompt, 'id' | 'createdAt' | 'currentVersionId' | 'labels'>>,
  changeNote: string,
  now = new Date().toISOString()
): { prompt: LibraryPrompt; version: PromptVersion } {
  const versionId = newId('pver');
  const next: LibraryPrompt = {
    ...prompt,
    ...patch,
    id: prompt.id,
    createdAt: prompt.createdAt,
    updatedAt: now,
    currentVersionId: versionId,
    labels: prompt.labels
  };
  if (patch.content !== undefined && patch.variables === undefined) {
    next.variables = extractVariables(next.content).map(name => {
      const prev = prompt.variables.find(item => item.name === name);
      return prev || { name };
    });
  }
  const version = versionFromPrompt(next, nextVersionNumber(versions, prompt.id), changeNote.trim() || 'Aktualisiert', versionId);
  return { prompt: next, version };
}

export function duplicatePromptRecord(prompt: LibraryPrompt, now = new Date().toISOString()) {
  return createPromptRecord(
    {
      title: `${prompt.title} (Kopie)`,
      description: prompt.description,
      content: prompt.content,
      variables: prompt.variables,
      tags: prompt.tags,
      category: prompt.category,
      language: prompt.language,
      targetModel: prompt.targetModel,
      technique: prompt.technique,
      source: prompt.source,
      licenseNote: prompt.licenseNote,
      changeNote: `Dupliziert von ${prompt.id}`
    },
    now
  );
}

export function setPromptLabel(prompt: LibraryPrompt, label: keyof PromptLabels, versionId: string): LibraryPrompt {
  return { ...prompt, labels: { ...prompt.labels, [label]: versionId } };
}

export function rollbackPromptRecord(
  prompt: LibraryPrompt,
  versions: PromptVersion[],
  versionId: string,
  now = new Date().toISOString()
): { prompt: LibraryPrompt; version: PromptVersion } {
  const snapshot = versions.find(item => item.id === versionId && item.promptId === prompt.id);
  if (!snapshot) throw new Error('Version nicht gefunden.');
  const restored = applyVersionSnapshot(prompt, snapshot, now);
  restored.currentVersionId = '';
  return updatePromptRecord(
    { ...prompt, labels: prompt.labels },
    versions,
    {
      title: restored.title,
      description: restored.description,
      content: restored.content,
      variables: restored.variables,
      tags: restored.tags,
      category: restored.category,
      language: restored.language,
      targetModel: restored.targetModel,
      technique: restored.technique
    },
    `Rollback auf Version ${snapshot.version}`,
    now
  );
}

export function filterPrompts(prompts: LibraryPrompt[], filter: PromptLibraryFilter): LibraryPrompt[] {
  const query = filter.query.trim().toLowerCase();
  return prompts.filter(prompt => {
    if (filter.favoritesOnly && !prompt.favorite) return false;
    if (filter.category && prompt.category !== filter.category) return false;
    if (filter.tag && !prompt.tags.includes(filter.tag)) return false;
    if (filter.technique && prompt.technique !== filter.technique) return false;
    if (filter.model && prompt.targetModel !== filter.model) return false;
    if (filter.language && prompt.language !== filter.language) return false;
    if (!query) return true;
    const hay = [prompt.title, prompt.description, prompt.content, prompt.tags.join(' '), prompt.category]
      .join('\n')
      .toLowerCase();
    return hay.includes(query);
  });
}

export function uniqueValues(prompts: LibraryPrompt[], key: 'category' | 'tag' | 'technique' | 'targetModel' | 'language'): string[] {
  const values = new Set<string>();
  for (const prompt of prompts) {
    if (key === 'tag') prompt.tags.forEach(tag => tag && values.add(tag));
    else {
      const value = prompt[key];
      if (value) values.add(value);
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

export function versionsForPrompt(versions: PromptVersion[], promptId: string): PromptVersion[] {
  return versions
    .filter(item => item.promptId === promptId)
    .sort((a, b) => b.version - a.version);
}

export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'eq', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i] });
      i += 1;
    } else {
      out.push({ type: 'add', text: b[j] });
      j += 1;
    }
  }
  while (i < n) {
    out.push({ type: 'del', text: a[i] });
    i += 1;
  }
  while (j < m) {
    out.push({ type: 'add', text: b[j] });
    j += 1;
  }
  return out;
}
