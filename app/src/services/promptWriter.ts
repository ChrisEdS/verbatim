import { normalizeAiProvider } from '../data/aiProviders';
import { DEFAULT_GEMINI_MODEL } from '../data/geminiModels';
import { WRITER_SYSTEM_PROMPT } from '../data/writerSystemPrompt';
import {
  AppSettings,
  PromptTechnique,
  PromptVariable,
  PromptWriterDraft,
  PromptWriterResult
} from '../types';
import { generateGeminiJson, TokenUsage } from './gemini';
import { isPromptTechnique, PROMPT_TECHNIQUES } from './promptStudio';

const WRITER_JSON_SHAPE = `{
  "prompt": "string",
  "techniques": [{ "id": "zero-shot|few-shot|chain-of-thought|self-consistency|prompt-chaining", "reason": "string" }],
  "variables": [{ "name": "string", "description": "string" }],
  "assumptions": ["string"],
  "weaknesses": ["string"]
}`;

const VARIABLE_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function extractVariables(text: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  VARIABLE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = VARIABLE_RE.exec(text))) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

export function mergeVariables(fromPrompt: string, listed: PromptVariable[]): PromptVariable[] {
  const byName = new Map<string, PromptVariable>();
  for (const item of listed) {
    const name = item.name.trim();
    if (!name) continue;
    byName.set(name, { name, description: item.description?.trim() || undefined });
  }
  for (const name of extractVariables(fromPrompt)) {
    if (!byName.has(name)) byName.set(name, { name });
  }
  return [...byName.values()];
}

export function buildWriterUserPayload(draft: PromptWriterDraft): string {
  const lines: string[] = [];
  lines.push(draft.mode === 'improve' ? 'MODE: Improve an existing prompt.' : 'MODE: Write a new prompt.');
  const missingTask = '(missing — mark as ' + '{{task}})';
  lines.push('TASK:\n' + (draft.task.trim() || missingTask));
  if (draft.mode === 'improve') {
    lines.push(`EXISTING PROMPT:\n${draft.existingPrompt.trim() || '(missing)'}`);
  }
  if (draft.targetModel.trim()) lines.push(`TARGET MODEL: ${draft.targetModel.trim()}`);
  if (draft.tone.trim()) lines.push(`TONE: ${draft.tone.trim()}`);
  if (draft.outputFormat.trim()) lines.push(`OUTPUT FORMAT: ${draft.outputFormat.trim()}`);
  if (draft.examples.trim()) {
    lines.push(`EXAMPLES FROM THE USER (use only these; do not invent more):\n${draft.examples.trim()}`);
  } else {
    lines.push('EXAMPLES FROM THE USER: none. Do not invent examples. If few-shot is needed, add {{example_1}} placeholders.');
  }
  if (draft.technique !== 'auto') {
    lines.push(`REQUESTED TECHNIQUE: ${draft.technique}. Use it and explain why it fits.`);
  } else {
    lines.push('REQUESTED TECHNIQUE: auto. Pick the simplest technique that achieves the goal.');
  }
  lines.push(
    'Do not use call recordings or any data that was not provided above. Invent no facts. Mark gaps as {{variable}}.'
  );
  lines.push(`Return ONLY JSON of the shape:\n${WRITER_JSON_SHAPE}`);
  lines.push('weaknesses: required in improve mode, otherwise []. techniques[].id must be one of the allowed ids, never "auto".');
  return lines.join('\n\n');
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => String(item).trim()).filter(Boolean);
}

function asTechniqueId(value: unknown): PromptTechnique | null {
  if (!isPromptTechnique(value) || value === 'auto') return null;
  return value;
}

export function parseWriterResult(json: unknown): PromptWriterResult {
  const record = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  const prompt = typeof record.prompt === 'string' ? record.prompt.trim() : '';
  if (!prompt) {
    throw new Error('Der Writer hat keinen Prompt geliefert.');
  }

  const techniquesRaw = Array.isArray(record.techniques) ? record.techniques : [];
  const techniques = techniquesRaw
    .map(item => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const id = asTechniqueId(row.id);
      const reason = typeof row.reason === 'string' ? row.reason.trim() : '';
      if (!id || !reason) return null;
      return { id, reason };
    })
    .filter((item): item is { id: PromptTechnique; reason: string } => Boolean(item));

  const variablesRaw = Array.isArray(record.variables) ? record.variables : [];
  const listed: PromptVariable[] = [];
  for (const item of variablesRaw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === 'string' ? row.name.trim().replace(/^\{\{|\}\}$/g, '') : '';
    if (!name) continue;
    const description = typeof row.description === 'string' ? row.description.trim() : '';
    listed.push({ name, description: description || undefined });
  }

  return {
    prompt,
    techniques: techniques.length ? techniques : [{ id: 'zero-shot', reason: 'Fallback: keine Technik geliefert.' }],
    variables: mergeVariables(prompt, listed),
    assumptions: asStringList(record.assumptions),
    weaknesses: asStringList(record.weaknesses)
  };
}

function writerExecutionModel(opts: {
  draft: PromptWriterDraft;
  appSettings?: AppSettings;
  model?: string;
}): string | undefined {
  const provider = normalizeAiProvider(opts.appSettings?.aiProvider);
  if (provider === 'gemini-cli') return DEFAULT_GEMINI_MODEL;
  return opts.model || opts.draft.targetModel || undefined;
}

export async function runPromptWriter(opts: {
  draft: PromptWriterDraft;
  appSettings?: AppSettings;
  apiKey?: string;
  model?: string;
  temperature?: number;
}): Promise<{ result: PromptWriterResult; usage: TokenUsage }> {
  const task = opts.draft.task.trim();
  if (!task) {
    throw new Error('needTask');
  }
  if (opts.draft.mode === 'improve' && !opts.draft.existingPrompt.trim()) {
    throw new Error('needExisting');
  }

  const generated = await generateGeminiJson<Record<string, unknown>>({
    settings: opts.appSettings,
    apiKey: opts.apiKey,
    // The target model is who the finished prompt is for. Gemini 3's high thinking
    // made "Prompt erzeugen" sit for over a minute, so the writer itself uses Flash Lite.
    model: writerExecutionModel(opts),
    systemInstruction: WRITER_SYSTEM_PROMPT,
    userText: buildWriterUserPayload(opts.draft),
    temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.2
  });

  return { result: parseWriterResult(generated.data), usage: generated.usage };
}

export { WRITER_SYSTEM_PROMPT, PROMPT_TECHNIQUES };
