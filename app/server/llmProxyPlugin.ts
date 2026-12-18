import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OPENAI_MODEL,
  isAllowedLocalLlmUrl,
  localChatCompletionsUrl,
  normalizeLocalBaseUrl
} from '../src/data/aiProviders';
import { MAX_INLINE_MB, MAX_JSON_BODY_BYTES } from '../src/data/uploadLimits';

const MAX_BODY_BYTES = MAX_JSON_BODY_BYTES;

type ChatBody = {
  apiKey?: string;
  model?: string;
  systemInstruction?: string;
  userText?: string;
  temperature?: number;
  json?: boolean;
  baseUrl?: string;
};

type TranscribeBody = {
  apiKey?: string;
  audioBase64?: string;
  mimeType?: string;
  language?: 'de' | 'en';
};

export function llmProxyMiddleware() {
  return createHandler();
}

export function llmProxyPlugin(): Plugin {
  const handler = llmProxyMiddleware();
  return {
    name: 'llm-proxy',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    }
  };
}

function isLocalRequest(req: IncomingMessage): boolean {
  const addr = req.socket.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1' || addr === '';
}

function createHandler() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url?.split('?')[0] || '';
    if (!url.startsWith('/api/llm')) {
      next();
      return;
    }
    if (!isLocalRequest(req)) {
      sendJson(res, 403, { error: 'LLM-Proxy nur von localhost.' });
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    void (async () => {
      try {
        if (url === '/api/llm/openai') {
          sendJson(res, 200, await proxyOpenAI(await readJsonBody<ChatBody>(req)));
          return;
        }
        if (url === '/api/llm/openai/transcribe') {
          sendJson(res, 200, await transcribeOpenAI(await readJsonBody<TranscribeBody>(req)));
          return;
        }
        if (url === '/api/llm/anthropic') {
          sendJson(res, 200, await proxyAnthropic(await readJsonBody<ChatBody>(req)));
          return;
        }
        if (url === '/api/llm/local') {
          sendJson(res, 200, await proxyLocal(await readJsonBody<ChatBody>(req)));
          return;
        }
        sendJson(res, 404, { error: 'Not found' });
      } catch (err) {
        const message = redactSecrets(err instanceof Error ? err.message : 'LLM-Anfrage fehlgeschlagen.');
        sendJson(res, 500, { error: message });
      }
    })();
  };
}

async function proxyOpenAI(body: ChatBody): Promise<{ text: string; usage?: TokenUsage }> {
  const apiKey = (body.apiKey || '').trim();
  if (!apiKey) throw new Error('OpenAI API-Schlüssel fehlt.');
  const userText = (body.userText || '').trim();
  if (!userText) throw new Error('Es fehlt ein Prompt.');

  const messages: Array<{ role: string; content: string }> = [];
  if (body.systemInstruction?.trim()) {
    messages.push({ role: 'system', content: body.systemInstruction.trim() });
  }
  messages.push({ role: 'user', content: userText });

  const payload: Record<string, unknown> = {
    model: (body.model || DEFAULT_OPENAI_MODEL).trim() || DEFAULT_OPENAI_MODEL,
    messages,
    temperature: typeof body.temperature === 'number' ? body.temperature : 0.2
  };
  if (body.json) payload.response_format = { type: 'json_object' };

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(openAiError(data) || `OpenAI-Anfrage fehlgeschlagen (${response.status}).`);
  }
  const text = openAiText(data);
  if (!text.trim()) throw new Error('OpenAI hat keine Antwort geliefert.');
  return { text, usage: usageFromOpenAi(data) };
}

async function transcribeOpenAI(body: TranscribeBody): Promise<{ text: string }> {
  const apiKey = (body.apiKey || '').trim();
  if (!apiKey) throw new Error('OpenAI API-Schlüssel fehlt.');
  const audioBase64 = (body.audioBase64 || '').trim();
  if (!audioBase64) throw new Error('Es fehlt Audio für die Transkription.');

  const mimeType = body.mimeType || 'audio/webm';
  const buffer = Buffer.from(audioBase64, 'base64');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `recording${extensionForMime(mimeType)}`);
  form.append('model', 'whisper-1');
  if (body.language) form.append('language', body.language);

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(openAiError(data) || `OpenAI-Transkription fehlgeschlagen (${response.status}).`);
  }
  const text = typeof data?.text === 'string' ? data.text : '';
  return { text: text.replace(/\s+/g, ' ').trim() };
}

async function proxyAnthropic(body: ChatBody): Promise<{ text: string; usage?: TokenUsage }> {
  const apiKey = (body.apiKey || '').trim();
  if (!apiKey) throw new Error('Anthropic API-Schlüssel fehlt.');
  const userText = (body.userText || '').trim();
  if (!userText) throw new Error('Es fehlt ein Prompt.');

  const payload: Record<string, unknown> = {
    model: (body.model || DEFAULT_ANTHROPIC_MODEL).trim() || DEFAULT_ANTHROPIC_MODEL,
    max_tokens: 8192,
    temperature: typeof body.temperature === 'number' ? body.temperature : 0.2,
    messages: [{ role: 'user', content: userText }]
  };
  if (body.systemInstruction?.trim()) {
    payload.system = body.systemInstruction.trim();
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && (data as { error?: { message?: string } }).error?.message) ||
      `Anthropic-Anfrage fehlgeschlagen (${response.status}).`;
    throw new Error(String(message));
  }
  const text = anthropicText(data);
  if (!text.trim()) throw new Error('Anthropic hat keine Antwort geliefert.');
  return { text, usage: usageFromAnthropic(data) };
}

async function proxyLocal(body: ChatBody): Promise<{ text: string; usage?: TokenUsage }> {
  const userText = (body.userText || '').trim();
  if (!userText) throw new Error('Es fehlt ein Prompt.');
  const baseUrl = normalizeLocalBaseUrl(body.baseUrl);
  if (!isAllowedLocalLlmUrl(baseUrl)) {
    throw new Error('Lokale LLM-URL muss localhost oder ein privates Netz sein.');
  }
  const url = localChatCompletionsUrl(baseUrl);
  const messages: Array<{ role: string; content: string }> = [];
  if (body.systemInstruction?.trim()) {
    messages.push({ role: 'system', content: body.systemInstruction.trim() });
  }
  messages.push({ role: 'user', content: userText });

  const payload: Record<string, unknown> = {
    model: (body.model || '').trim() || 'llama3.2',
    messages,
    temperature: typeof body.temperature === 'number' ? body.temperature : 0.2,
    stream: false
  };
  if (body.json) payload.response_format = { type: 'json_object' };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(() => null);

  if (!response) {
    throw new Error(`Lokales Modell nicht erreichbar unter ${url}.`);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const fallback =
      body.json && /response_format|json_object/i.test(openAiError(data) || '')
        ? await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, response_format: undefined })
          })
        : null;
    if (fallback) {
      const retry = await fallback.json().catch(() => ({}));
      if (fallback.ok) {
        const text = openAiText(retry);
        if (!text.trim()) throw new Error('Lokales Modell hat keine Antwort geliefert.');
        return { text, usage: usageFromOpenAi(retry) };
      }
    }
    throw new Error(openAiError(data) || `Lokales Modell fehlgeschlagen (${response.status}).`);
  }
  const text = openAiText(data);
  if (!text.trim()) throw new Error('Lokales Modell hat keine Antwort geliefert.');
  return { text, usage: usageFromOpenAi(data) };
}

type TokenUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated: boolean;
};

function openAiText(data: unknown): string {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const choices = Array.isArray(record.choices) ? record.choices : [];
  const first = choices[0] && typeof choices[0] === 'object' ? (choices[0] as Record<string, unknown>) : {};
  const message = first.message && typeof first.message === 'object' ? (first.message as Record<string, unknown>) : {};
  return String(message.content || first.text || '').trim();
}

function openAiError(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const error = (data as { error?: { message?: string } | string }).error;
  if (typeof error === 'string') return error;
  return error?.message || '';
}

function usageFromOpenAi(data: unknown): TokenUsage | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const usage = (data as { usage?: Record<string, unknown> }).usage;
  if (!usage) return undefined;
  const promptTokens = Number(usage.prompt_tokens);
  const completionTokens = Number(usage.completion_tokens);
  const totalTokens = Number(usage.total_tokens);
  if (!Number.isFinite(promptTokens) || !Number.isFinite(completionTokens)) return undefined;
  return {
    promptTokens,
    completionTokens,
    totalTokens: Number.isFinite(totalTokens) ? totalTokens : promptTokens + completionTokens,
    estimated: false
  };
}

function anthropicText(data: unknown): string {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const content = Array.isArray(record.content) ? record.content : [];
  return content
    .map(part => {
      if (!part || typeof part !== 'object') return '';
      const row = part as Record<string, unknown>;
      return typeof row.text === 'string' ? row.text : '';
    })
    .join('')
    .trim();
}

function usageFromAnthropic(data: unknown): TokenUsage | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const usage = (data as { usage?: Record<string, unknown> }).usage;
  if (!usage) return undefined;
  const promptTokens = Number(usage.input_tokens);
  const completionTokens = Number(usage.output_tokens);
  if (!Number.isFinite(promptTokens) || !Number.isFinite(completionTokens)) return undefined;
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: false
  };
}

function extensionForMime(mimeType?: string): string {
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) return '.mp3';
  if (mime.includes('wav')) return '.wav';
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return '.m4a';
  if (mime.includes('ogg')) return '.ogg';
  if (mime.includes('webm')) return '.webm';
  return '.webm';
}

function redactSecrets(message: string): string {
  return message
    .replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]')
    .replace(/(Authorization["'\s:]+Bearer\s+)[^"'\s]+/gi, '$1[redacted]')
    .replace(/(x-api-key["'\s:]+)[^"'\s]+/gi, '$1[redacted]');
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error(`Die Datei ist zu groß für den lokalen LLM-Proxy (max. ${MAX_INLINE_MB} MB).`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8') || '{}';
        resolve(JSON.parse(raw) as T);
      } catch {
        reject(new Error('Ungültiger JSON-Request.'));
      }
    });
    req.on('error', reject);
  });
}
