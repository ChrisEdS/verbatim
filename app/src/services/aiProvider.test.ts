import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateRemoteCompletion, transcribeWithOpenAI } from './aiProvider';

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body
  } as Response;
}

describe('generateRemoteCompletion', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts OpenAI chat requests to the local proxy', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ text: '{"ok":true}', usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 } })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateRemoteCompletion({
      provider: 'openai',
      openaiApiKey: 'sk-test-key',
      openaiModel: 'gpt-4o-mini',
      userText: 'Hello',
      json: true
    });

    expect(result.text).toContain('ok');
    expect(result.usage.totalTokens).toBe(5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/llm/openai');
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.apiKey).toBe('sk-test-key');
    expect(body.model).toBe('gpt-4o-mini');
    expect(body.json).toBe(true);
  });

  it('posts Anthropic requests to the local proxy', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: 'Hi' }));
    vi.stubGlobal('fetch', fetchMock);

    await generateRemoteCompletion({
      provider: 'anthropic',
      anthropicApiKey: 'sk-ant-test',
      userText: 'Hello'
    });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/llm/anthropic');
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.apiKey).toBe('sk-ant-test');
  });
});

describe('transcribeWithOpenAI', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends audio to the OpenAI transcribe proxy', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: 'Hallo Welt' }));
    vi.stubGlobal('fetch', fetchMock);

    const text = await transcribeWithOpenAI({
      apiKey: 'sk-test',
      language: 'de',
      audio: { mimeType: 'audio/webm', base64: 'aaa' }
    });

    expect(text).toBe('Hallo Welt');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/llm/openai/transcribe');
  });
});
