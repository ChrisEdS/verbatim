import { AiStyleLevel, DictationTone, SummaryData } from '../types';
import { loadJson, saveJson } from './storage';

export const AI_STYLE_MAX_CHANGES = 5;
export const AI_STYLE_DRAFT_KEY = 'call_summarizer_ai_style_draft';
export const AI_STYLE_LAYOUT_KEY = 'call_summarizer_ai_style_layout';

export interface AiStyleLayout {
  reportOpen: boolean;
  split: number;
  height: number;
}

export const DEFAULT_AI_STYLE_LAYOUT: AiStyleLayout = {
  reportOpen: false,
  split: 50,
  height: 520
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function loadAiStyleLayout(): AiStyleLayout {
  const saved = loadJson<Partial<AiStyleLayout> | null>(AI_STYLE_LAYOUT_KEY, null);
  return {
    reportOpen: saved?.reportOpen === true,
    split: clamp(typeof saved?.split === 'number' ? saved.split : DEFAULT_AI_STYLE_LAYOUT.split, 28, 72),
    height: clamp(typeof saved?.height === 'number' ? saved.height : DEFAULT_AI_STYLE_LAYOUT.height, 280, 1200)
  };
}

export function saveAiStyleLayout(layout: AiStyleLayout): void {
  saveJson(AI_STYLE_LAYOUT_KEY, {
    reportOpen: layout.reportOpen,
    split: clamp(layout.split, 28, 72),
    height: clamp(layout.height, 280, 1200)
  });
}

export function isDefaultAiStyleLayout(layout: AiStyleLayout): boolean {
  return (
    layout.reportOpen === DEFAULT_AI_STYLE_LAYOUT.reportOpen
    && layout.split === DEFAULT_AI_STYLE_LAYOUT.split
    && layout.height === DEFAULT_AI_STYLE_LAYOUT.height
  );
}

export interface AiStyleResult {
  text: string;
  changes: string[];
  uncertainties: string[];
}

export interface AiStyleSummaryResult {
  summary: SummaryData;
  changes: string[];
  uncertainties: string[];
}

export interface AiStylePromptInput {
  text: string;
  level: AiStyleLevel;
  tone?: DictationTone;
  audience?: string;
  dictionaryTerms?: string;
}

export interface AiStyleDraft {
  source: string;
  fileName?: string;
  level: AiStyleLevel;
  tone: DictationTone;
  audience: string;
  result: AiStyleResult | null;
  previous: AiStyleResult | null;
}

const LEVEL_GUIDE: Record<AiStyleLevel, string> = {
  1: 'Level 1 (light): Remove only obvious filler openers/closers, AI vocabulary, and emojis. Keep sentence structure largely intact. Changes: minimal.',
  2: 'Level 2 (medium): Tighten sentences, vary rhythm, dissolve rhetorical patterns, turn bullet lists into prose where helpful, and make abstract claims concrete. Length: about 10-20% shorter.',
  3: 'Level 3 (radical): Rewrite at the core. Use direct, concrete language and active verbs. Clear stance, natural flow. Cut anything that carries no information. Length: about 20-40% shorter. Facts stay exact.'
};

const TONE_GUIDE: Record<DictationTone, string> = {
  formal: 'Tone: formal, factual, professional.',
  casual: 'Tone: conversational and relaxed.',
  very_casual: 'Tone: informal, like a competent colleague. Contractions are fine.',
  excited: 'Tone: warmer and more energetic, without hype or slogans.'
};

const EDITOR_RULES = `You are an experienced editor. Your task is to rewrite AI-sounding text so it reads as if a competent human wrote it. Content, facts, numbers, names, and core claims MUST remain unchanged. Invent nothing.

TYPICAL AI PATTERNS TO REMOVE
1. Stock openers and closers: "In today's fast-paced world", "It is important to note", "In summary", "Let's dive in", "Hope this helps"; German: "In der heutigen schnelllebigen Welt", "Es ist wichtig zu beachten", "Zusammenfassend lässt sich sagen", "Lass uns eintauchen", "Hoffentlich hilft dir das weiter".
2. Popular AI words: unleash, journey, landscape, seamless, holistic, robust, synergies, game-changer, revolutionize, tailored, indispensable, key to success, tapestry, delve, leverage; German: entfesseln, Reise, Landschaft, nahtlos, ganzheitlich, robust, Synergien, Game-Changer, revolutionieren, maßgeschneidert, unverzichtbar, Schlüssel zum Erfolg.
3. Rhetorical patterns: "Not only X, but also Y", "It's not about X, it's about Y", constant rule-of-three lists, rhetorical questions as transitions, fake suspense ("And the best part?").
4. Formal tics: excessive em dashes, emojis, unnecessary bold, subheadings in short texts, wall-to-wall bullets instead of prose.
5. Empty statements: sentences that say nothing concrete, exaggerations, superlatives without evidence, stacked hedging ("could potentially possibly").
6. Uniform rhythm: sentences of the same length and shape. Mix short and long sentences.
7. Unnecessary meta comments, repetition, and end summaries.

RULES
- Do not invent facts, numbers, quotes, or examples.
- Leave technical terms, proper names, code, and quotations unchanged.
- Do not introduce new AI patterns (no em-dash chains, no "not only…but" constructions).
- Be concrete instead of abstract, active instead of passive, and prefer simple, direct words.
- If a passage is empty of content, cut it rather than rephrase it.
- Reply in the language of the input text.`;

export function isAiStyleLevel(value: unknown): value is AiStyleLevel {
  return value === 1 || value === 2 || value === 3;
}

export function normalizeAiStyleLevel(value: unknown): AiStyleLevel {
  return isAiStyleLevel(value) ? value : 2;
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => String(item).trim()).filter(Boolean);
}

function pickSameLengthList(next: unknown, original: string[]): string[] {
  const list = asStringList(next);
  return list.length === original.length ? list : original;
}

function notesFrom(json: Record<string, unknown>): Pick<AiStyleResult, 'changes' | 'uncertainties'> {
  return {
    changes: asStringList(json.changes).slice(0, AI_STYLE_MAX_CHANGES),
    uncertainties: asStringList(json.uncertainties)
  };
}

function asRecord(json: unknown): Record<string, unknown> {
  if (!json || typeof json !== 'object') return {};
  return json as Record<string, unknown>;
}

function promptPreamble(input: Omit<AiStylePromptInput, 'text'>): string {
  const audience = input.audience?.trim()
    ? `- Audience: ${input.audience.trim()}`
    : '- Audience: (not specified)';
  const tone = input.tone ? `- ${TONE_GUIDE[input.tone]}` : '- Tone: keep the existing register.';
  const terms = input.dictionaryTerms?.trim()
    ? `- Preserve these spellings if they appear: ${input.dictionaryTerms.trim()}`
    : '';

  return `${EDITOR_RULES}

${LEVEL_GUIDE[input.level]}
${tone}
${audience}
${terms}`.trim();
}

export function buildAiStylePrompt(input: AiStylePromptInput): string {
  return `${promptPreamble(input)}

Return ONLY JSON:
{ "text": "string", "changes": ["string"], "uncertainties": ["string"] }

- text: the rewritten text only, no intro or commentary.
- changes: 3 to 5 short bullets on which patterns were removed and what was cut. Maximum ${AI_STYLE_MAX_CHANGES}.
- uncertainties: places where the meaning was unclear or a fact should be checked. Use [] if none.

Text:
${input.text}`;
}

export function buildAiStyleSummaryPrompt(input: AiStylePromptInput & { summary: SummaryData }): string {
  const { summary } = input;
  return `${promptPreamble(input)}

Rewrite this meeting summary in place. Keep the same sections and the same number of list items. Rewrite wording only.

Return ONLY JSON:
{
  "executiveSummary": "string",
  "keyTopics": ["string"],
  "decisions": ["string"],
  "openQuestions": ["string"],
  "nextSteps": ["string"],
  "changes": ["string"],
  "uncertainties": ["string"]
}

Counts that must stay exact:
- keyTopics: ${summary.keyTopics.length} items
- decisions: ${summary.decisions.length} items
- openQuestions: ${summary.openQuestions.length} items
- nextSteps: ${summary.nextSteps.length} items

- Do not merge, drop, or add list items.
- Do not invent facts.
- changes: 3 to 5 short bullets. Maximum ${AI_STYLE_MAX_CHANGES}.
- uncertainties: [] if none.

Source JSON:
${JSON.stringify({
    executiveSummary: summary.executiveSummary,
    keyTopics: summary.keyTopics,
    decisions: summary.decisions,
    openQuestions: summary.openQuestions,
    nextSteps: summary.nextSteps
  })}`;
}

export function parseAiStyleResult(json: unknown, source: string): AiStyleResult {
  const record = asRecord(json);
  const text = typeof record.text === 'string' ? record.text.trim() : '';
  return {
    text: text || source,
    ...notesFrom(record)
  };
}

export function parseAiStyleSummary(json: unknown, original: SummaryData): AiStyleSummaryResult {
  const record = asRecord(json);
  const executive =
    typeof record.executiveSummary === 'string' ? record.executiveSummary.trim() : '';
  return {
    summary: {
      executiveSummary: executive || original.executiveSummary,
      technicalSummary: original.technicalSummary,
      keyTopics: pickSameLengthList(record.keyTopics, original.keyTopics),
      decisions: pickSameLengthList(record.decisions, original.decisions),
      openQuestions: pickSameLengthList(record.openQuestions, original.openQuestions),
      nextSteps: pickSameLengthList(record.nextSteps, original.nextSteps)
    },
    ...notesFrom(record)
  };
}

const TONES: DictationTone[] = ['formal', 'casual', 'very_casual', 'excited'];

function isTone(value: unknown): value is DictationTone {
  return typeof value === 'string' && TONES.includes(value as DictationTone);
}

export function defaultAiStyleDraft(tone: DictationTone = 'formal'): AiStyleDraft {
  return {
    source: '',
    level: 2,
    tone,
    audience: '',
    result: null,
    previous: null
  };
}

export function loadAiStyleDraft(fallbackTone: DictationTone = 'formal'): AiStyleDraft {
  const saved = loadJson<Partial<AiStyleDraft> | null>(AI_STYLE_DRAFT_KEY, null);
  const base = defaultAiStyleDraft(fallbackTone);
  if (!saved) return base;
  return {
    source: typeof saved.source === 'string' ? saved.source : '',
    fileName: typeof saved.fileName === 'string' ? saved.fileName : undefined,
    level: normalizeAiStyleLevel(saved.level),
    tone: isTone(saved.tone) ? saved.tone : fallbackTone,
    audience: typeof saved.audience === 'string' ? saved.audience : '',
    result: parseStoredResult(saved.result),
    previous: parseStoredResult(saved.previous)
  };
}

export function saveAiStyleDraft(draft: AiStyleDraft): void {
  saveJson(AI_STYLE_DRAFT_KEY, draft);
}

function parseStoredResult(value: unknown): AiStyleResult | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.text !== 'string') return null;
  return {
    text: record.text,
    changes: asStringList(record.changes).slice(0, AI_STYLE_MAX_CHANGES),
    uncertainties: asStringList(record.uncertainties)
  };
}
