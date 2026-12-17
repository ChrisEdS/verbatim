import {
  defaultModelForProvider,
  modelForProvider,
  normalizeAiProvider,
  normalizeLocalBaseUrl
} from '../data/aiProviders';
import { AiProviderId, AppSettings } from '../types';

type TokenUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated: boolean;
};

export interface AiCallSettings {
  provider: AiProviderId;
  apiKey?: string;
  model?: string;
  openaiApiKey?: string;
  openaiModel?: string;
  anthropicApiKey?: string;
  anthropicModel?: string;
  localBaseUrl?: string;
  localModel?: string;
}

export interface RemoteGenerateOptions extends AiCallSettings {
  systemInstruction?: string;
  userText: string;
  temperature?: number;
  json?: boolean;
}

export function aiCallSettingsFrom(
  opts: Partial<AiCallSettings> & { settings?: AppSettings }
): AiCallSettings {
  const settings = opts.settings;
  const provider = normalizeAiProvider(opts.provider || settings?.aiProvider);
  return {
    provider,
    apiKey: (opts.apiKey || settings?.geminiApiKey || '').trim(),
    model: (opts.model || modelForProvider(settings, undefined)).trim() || defaultModelForProvider(provider),
    openaiApiKey: (opts.openaiApiKey || settings?.openaiApiKey || '').trim(),
    openaiModel: (opts.openaiModel || settings?.openaiModel || '').trim(),
    anthropicApiKey: (opts.anthropicApiKey || settings?.anthropicApiKey || '').trim(),
    anthropicModel: (opts.anthropicModel || settings?.anthropicModel || '').trim(),
    localBaseUrl: normalizeLocalBaseUrl(opts.localBaseUrl || settings?.localBaseUrl),
    localModel: (opts.localModel || settings?.localModel || '').trim()
  };
}

export async function generateRemoteCompletion(
  opts: RemoteGenerateOptions
): Promise<{ text: string; usage: TokenUsage }> {
  const provider = normalizeAiProvider(opts.provider);
  const userText = (opts.userText || '').trim();
  if (!userText) {
    throw new Error('Es fehlt ein Prompt.');
  }

  const payload = {
    model: resolvedModel(opts, provider),
    systemInstruction: opts.systemInstruction?.trim() || undefined,
    userText,
    temperature: opts.temperature,
    json: Boolean(opts.json),
    apiKey: provider === 'openai' ? opts.openaiApiKey : provider === 'anthropic' ? opts.anthropicApiKey : undefined,
    baseUrl: provider === 'local' ? opts.localBaseUrl : undefined
  };

  const path =
    provider === 'openai'
      ? '/api/llm/openai'
      : provider === 'anthropic'
        ? '/api/llm/anthropic'
        : '/api/llm/local';

  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {
    throw new Error(
      'Lokaler LLM-Proxy nicht erreichbar. Bitte `npm run dev` im Ordner app/ verwenden.'
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(redactRemoteSecrets(data?.error || `Anfrage fehlgeschlagen (${response.status}).`));
  }
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text) {
    throw new Error(
      provider === 'openai'
        ? 'OpenAI hat keine Antwort geliefert.'
        : provider === 'anthropic'
          ? 'Anthropic hat keine Antwort geliefert.'
          : 'Das lokale Modell hat keine Antwort geliefert.'
    );
  }
  const usage = usageFromProxy(data?.usage, `${opts.systemInstruction || ''}\n${userText}`, text);
  return { text, usage };
}

export async function transcribeWithOpenAI(opts: {
  apiKey?: string;
  audio: { mimeType: string; base64: string };
  language: 'de' | 'en';
}): Promise<string> {
  const apiKey = (opts.apiKey || '').trim();
  if (!apiKey) {
    throw new Error('OpenAI API-Schlüssel fehlt.');
  }
  let response: Response;
  try {
    response = await fetch('/api/llm/openai/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey,
        audioBase64: opts.audio.base64,
        mimeType: opts.audio.mimeType,
        language: opts.language
      })
    });
  } catch {
    throw new Error(
      'Lokaler LLM-Proxy nicht erreichbar. Bitte `npm run dev` im Ordner app/ verwenden.'
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(redactRemoteSecrets(data?.error || `OpenAI-Transkription fehlgeschlagen (${response.status}).`));
  }
  return String(data?.text || '').replace(/\s+/g, ' ').trim();
}

function resolvedModel(opts: AiCallSettings, provider: AiProviderId): string {
  if (opts.model?.trim()) return opts.model.trim();
  if (provider === 'openai') return (opts.openaiModel || '').trim() || defaultModelForProvider(provider);
  if (provider === 'anthropic') return (opts.anthropicModel || '').trim() || defaultModelForProvider(provider);
  if (provider === 'local') return (opts.localModel || '').trim() || defaultModelForProvider(provider);
  return defaultModelForProvider(provider);
}

function usageFromProxy(meta: unknown, prompt: string, completion: string): TokenUsage {
  if (meta && typeof meta === 'object') {
    const record = meta as Record<string, unknown>;
    const promptTokens = Number(record.promptTokens);
    const completionTokens = Number(record.completionTokens);
    const totalTokens = Number(record.totalTokens);
    if (Number.isFinite(promptTokens) && promptTokens >= 0 && Number.isFinite(completionTokens) && completionTokens >= 0) {
      return {
        promptTokens,
        completionTokens,
        totalTokens: Number.isFinite(totalTokens) && totalTokens >= 0 ? totalTokens : promptTokens + completionTokens,
        estimated: record.estimated === true
      };
    }
  }
  const promptTokens = Math.max(1, Math.ceil((prompt || '').length / 4));
  const completionTokens = Math.max(0, Math.ceil((completion || '').length / 4));
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: true
  };
}

function redactRemoteSecrets(message: string): string {
  return String(message || '')
    .replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]');
}
