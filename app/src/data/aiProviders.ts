import { DEFAULT_GEMINI_MODEL } from './geminiModels';
import { AiProviderId, AppSettings } from '../types';

export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-5';
export const DEFAULT_LOCAL_BASE_URL = 'http://127.0.0.1:11434/v1';
export const DEFAULT_LOCAL_MODEL = 'llama3.2';

export const AI_PROVIDER_IDS: AiProviderId[] = [
  'gemini-cli',
  'gemini-api',
  'openai',
  'anthropic',
  'local'
];

export function normalizeAiProvider(value: unknown): AiProviderId {
  if (
    value === 'gemini-cli' ||
    value === 'gemini-api' ||
    value === 'openai' ||
    value === 'anthropic' ||
    value === 'local'
  ) {
    return value;
  }
  return 'gemini-cli';
}

export function defaultModelForProvider(provider: AiProviderId): string {
  switch (provider) {
    case 'openai':
      return DEFAULT_OPENAI_MODEL;
    case 'anthropic':
      return DEFAULT_ANTHROPIC_MODEL;
    case 'local':
      return DEFAULT_LOCAL_MODEL;
    default:
      return DEFAULT_GEMINI_MODEL;
  }
}

export function modelForProvider(settings?: Partial<AppSettings> | null, override?: string): string {
  if (override?.trim()) return override.trim();
  const provider = normalizeAiProvider(settings?.aiProvider);
  switch (provider) {
    case 'openai':
      return (settings?.openaiModel || '').trim() || DEFAULT_OPENAI_MODEL;
    case 'anthropic':
      return (settings?.anthropicModel || '').trim() || DEFAULT_ANTHROPIC_MODEL;
    case 'local':
      return (settings?.localModel || '').trim() || DEFAULT_LOCAL_MODEL;
    default:
      return (settings?.geminiModel || '').trim() || DEFAULT_GEMINI_MODEL;
  }
}

export function providerSupportsAudio(provider: AiProviderId): boolean {
  return provider === 'gemini-cli' || provider === 'gemini-api' || provider === 'openai';
}

export function normalizeLocalBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim() || DEFAULT_LOCAL_BASE_URL;
  return trimmed.replace(/\/+$/, '');
}

export function isAllowedLocalLlmUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  const parts = host.split('.').map(part => Number(part));
  if (parts.length === 4 && parts.every(part => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

export function localChatCompletionsUrl(base: string): string {
  const trimmed = normalizeLocalBaseUrl(base);
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  if (trimmed.endsWith('/v1')) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

export function providerIsReady(
  settings?: Partial<AppSettings> | null,
  cliAuthenticated = false
): boolean {
  const provider = normalizeAiProvider(settings?.aiProvider);
  switch (provider) {
    case 'gemini-cli':
      return cliAuthenticated;
    case 'gemini-api':
      return Boolean(settings?.geminiApiKey?.trim());
    case 'openai':
      return Boolean(settings?.openaiApiKey?.trim());
    case 'anthropic':
      return Boolean(settings?.anthropicApiKey?.trim());
    case 'local':
      return isAllowedLocalLlmUrl(normalizeLocalBaseUrl(settings?.localBaseUrl));
    default:
      return false;
  }
}

export function modelPatchForProvider(provider: AiProviderId, model: string): Partial<AppSettings> {
  switch (provider) {
    case 'openai':
      return { openaiModel: model };
    case 'anthropic':
      return { anthropicModel: model };
    case 'local':
      return { localModel: model };
    default:
      return { geminiModel: model };
  }
}
