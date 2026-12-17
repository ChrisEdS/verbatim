import { describe, expect, it } from 'vitest';
import {
  isAllowedLocalLlmUrl,
  localChatCompletionsUrl,
  modelForProvider,
  normalizeAiProvider,
  normalizeLocalBaseUrl,
  providerIsReady
} from './aiProviders';

describe('aiProviders', () => {
  it('falls back unknown providers to gemini-cli', () => {
    expect(normalizeAiProvider('openai')).toBe('openai');
    expect(normalizeAiProvider('nope')).toBe('gemini-cli');
    expect(normalizeAiProvider(undefined)).toBe('gemini-cli');
  });

  it('picks the model for the active provider', () => {
    expect(modelForProvider({ aiProvider: 'openai', openaiModel: 'gpt-4o' })).toBe('gpt-4o');
    expect(modelForProvider({ aiProvider: 'anthropic' })).toBe('claude-sonnet-4-5');
    expect(modelForProvider({ aiProvider: 'local', localModel: 'qwen2.5' })).toBe('qwen2.5');
  });

  it('allows loopback and private LLM URLs only', () => {
    expect(isAllowedLocalLlmUrl('http://127.0.0.1:11434/v1')).toBe(true);
    expect(isAllowedLocalLlmUrl('http://localhost:1234/v1')).toBe(true);
    expect(isAllowedLocalLlmUrl('http://192.168.1.10:11434/v1')).toBe(true);
    expect(isAllowedLocalLlmUrl('https://api.openai.com/v1')).toBe(false);
    expect(isAllowedLocalLlmUrl('not a url')).toBe(false);
  });

  it('builds chat completion URLs from a base', () => {
    expect(localChatCompletionsUrl('http://127.0.0.1:11434/v1')).toBe(
      'http://127.0.0.1:11434/v1/chat/completions'
    );
    expect(normalizeLocalBaseUrl('http://127.0.0.1:11434/v1/')).toBe('http://127.0.0.1:11434/v1');
  });

  it('treats OpenAI as ready only with a key', () => {
    expect(providerIsReady({ aiProvider: 'openai', openaiApiKey: '' })).toBe(false);
    expect(providerIsReady({ aiProvider: 'openai', openaiApiKey: 'sk-test' })).toBe(true);
    expect(providerIsReady({ aiProvider: 'gemini-cli' }, true)).toBe(true);
  });
});
