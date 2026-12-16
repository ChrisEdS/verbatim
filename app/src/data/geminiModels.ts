export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';

export const GEMINI_CLI_MODELS = [
  { id: 'gemini-3.1-flash-lite', label: '3.1 Flash Lite', hintDe: 'Schnell, Standard', hintEn: 'Fast, default' },
  { id: 'gemini-3.8-flash', label: '3.8 Flash', hintDe: 'Aktueller, ausgewogen', hintEn: 'Newer, balanced' },
  { id: 'gemini-2.5-pro', label: '2.5 Pro', hintDe: 'Gründlicher', hintEn: 'More thorough' },
  { id: 'gemini-3.1-pro-preview', label: '3.1 Pro Preview', hintDe: 'Stärkstes Preview', hintEn: 'Strongest preview' }
] as const;

export type GeminiCliModelId = (typeof GEMINI_CLI_MODELS)[number]['id'];

export function geminiModelOptions(current?: string) {
  const value = (current || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
  const known = GEMINI_CLI_MODELS.map(model => ({
    id: model.id,
    label: `${model.label} · ${model.id}`
  }));
  if (!known.some(model => model.id === value)) {
    known.unshift({ id: value as GeminiCliModelId, label: value });
  }
  return { value, options: known };
}
