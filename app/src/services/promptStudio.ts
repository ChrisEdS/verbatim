import {
  PromptStudioSettings,
  PromptStudioTab,
  PromptTechnique,
  PromptVariable,
  PromptWriterDraft,
  PromptWriterResult
} from '../types';
import { loadJson, saveJson } from './storage';

export const PROMPT_STUDIO_SCHEMA_VERSION = 1 as const;

export const PROMPT_LIBRARY_KEY = 'call_summarizer_prompt_library';
export const PROMPT_VERSIONS_KEY = 'call_summarizer_prompt_versions';
export const PROMPT_TESTS_KEY = 'call_summarizer_prompt_tests';
export const PROMPT_WRITER_DRAFT_KEY = 'call_summarizer_prompt_writer_draft';
export const PROMPT_STUDIO_SETTINGS_KEY = 'call_summarizer_prompt_studio';

export const DEFAULT_TOKEN_LIMIT = 50_000;

export const PROMPT_TECHNIQUES: Exclude<PromptTechnique, 'auto'>[] = [
  'zero-shot',
  'few-shot',
  'chain-of-thought',
  'self-consistency',
  'prompt-chaining'
];

export const DEFAULT_PROMPT_STUDIO_SETTINGS: PromptStudioSettings = {
  schemaVersion: PROMPT_STUDIO_SCHEMA_VERSION,
  starterPacksEnabled: true,
  tokenLimitPerRun: DEFAULT_TOKEN_LIMIT
};

export const DEFAULT_WRITER_DRAFT: PromptWriterDraft = {
  mode: 'write',
  task: '',
  targetModel: '',
  tone: '',
  outputFormat: '',
  examples: '',
  technique: 'auto',
  existingPrompt: '',
  result: null
};

export const PROMPT_STUDIO_TABS: PromptStudioTab[] = ['writer', 'library', 'tests'];

export function isPromptTechnique(value: unknown): value is PromptTechnique {
  return value === 'auto' || PROMPT_TECHNIQUES.includes(value as Exclude<PromptTechnique, 'auto'>);
}

export function isPromptStudioTab(value: unknown): value is PromptStudioTab {
  return value === 'writer' || value === 'library' || value === 'tests';
}

export function loadPromptStudioSettings(): PromptStudioSettings {
  const saved = loadJson<Partial<PromptStudioSettings> | null>(PROMPT_STUDIO_SETTINGS_KEY, null);
  const limit = Number(saved?.tokenLimitPerRun);
  return {
    schemaVersion: PROMPT_STUDIO_SCHEMA_VERSION,
    starterPacksEnabled: saved?.starterPacksEnabled !== false,
    tokenLimitPerRun:
      Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_TOKEN_LIMIT
  };
}

export function savePromptStudioSettings(settings: PromptStudioSettings): void {
  saveJson(PROMPT_STUDIO_SETTINGS_KEY, {
    schemaVersion: PROMPT_STUDIO_SCHEMA_VERSION,
    starterPacksEnabled: settings.starterPacksEnabled,
    tokenLimitPerRun: settings.tokenLimitPerRun
  });
}

export function loadWriterDraft(): PromptWriterDraft {
  const saved = loadJson<Partial<PromptWriterDraft> | null>(PROMPT_WRITER_DRAFT_KEY, null);
  if (!saved) return { ...DEFAULT_WRITER_DRAFT };
  return {
    mode: saved.mode === 'improve' ? 'improve' : 'write',
    task: typeof saved.task === 'string' ? saved.task : '',
    targetModel: typeof saved.targetModel === 'string' ? saved.targetModel : '',
    tone: typeof saved.tone === 'string' ? saved.tone : '',
    outputFormat: typeof saved.outputFormat === 'string' ? saved.outputFormat : '',
    examples: typeof saved.examples === 'string' ? saved.examples : '',
    technique: isPromptTechnique(saved.technique) ? saved.technique : 'auto',
    existingPrompt: typeof saved.existingPrompt === 'string' ? saved.existingPrompt : '',
    result: parseWriterResultSnapshot(saved.result)
  };
}

function parseWriterResultSnapshot(value: unknown): PromptWriterResult | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<PromptWriterResult>;
  if (typeof record.prompt !== 'string' || !record.prompt.trim()) return null;
  return {
    prompt: record.prompt,
    techniques: Array.isArray(record.techniques)
      ? record.techniques
          .filter(item => item && typeof item === 'object' && isPromptTechnique(item.id) && typeof item.reason === 'string')
          .map(item => ({ id: item.id, reason: item.reason }))
      : [],
    variables: Array.isArray(record.variables)
      ? record.variables
          .filter((item): item is PromptVariable => Boolean(item && typeof item === 'object' && typeof item.name === 'string'))
          .map(item => ({ name: item.name, description: item.description }))
      : [],
    assumptions: Array.isArray(record.assumptions)
      ? record.assumptions.map(item => String(item).trim()).filter(Boolean)
      : [],
    weaknesses: Array.isArray(record.weaknesses)
      ? record.weaknesses.map(item => String(item).trim()).filter(Boolean)
      : []
  };
}

export function saveWriterDraft(draft: PromptWriterDraft): void {
  saveJson(PROMPT_WRITER_DRAFT_KEY, draft);
}
