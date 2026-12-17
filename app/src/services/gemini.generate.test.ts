import { describe, expect, it } from 'vitest';
import { addTokenUsage, estimateTokenUsage, shortGeminiError, usageFromMetadata } from './gemini';

describe('token usage helpers', () => {
  it('estimates tokens from character length', () => {
    const usage = estimateTokenUsage('abcd', 'abcdefgh');
    expect(usage.promptTokens).toBe(1);
    expect(usage.completionTokens).toBe(2);
    expect(usage.totalTokens).toBe(3);
    expect(usage.estimated).toBe(true);
  });

  it('prefers API metadata when present', () => {
    const usage = usageFromMetadata(
      { promptTokenCount: 10, candidatesTokenCount: 4, totalTokenCount: 14 },
      'ignored',
      'ignored'
    );
    expect(usage).toEqual({ promptTokens: 10, completionTokens: 4, totalTokens: 14, estimated: false });
  });

  it('adds usage and marks mixed estimates', () => {
    const sum = addTokenUsage(
      { promptTokens: 2, completionTokens: 3, totalTokens: 5, estimated: false },
      { promptTokens: 1, completionTokens: 1, totalTokens: 2, estimated: true }
    );
    expect(sum).toEqual({ promptTokens: 3, completionTokens: 4, totalTokens: 7, estimated: true });
  });

  it('redacts OpenAI and Anthropic keys in error text', () => {
    expect(shortGeminiError('failed sk-ant-abcdefghijklmnopqrstuvwxyz here')).not.toMatch(/sk-ant-abcdefghijklmnopqrstuvwxyz/);
    expect(shortGeminiError('failed sk-proj-abcdefghijklmnopqrstuvwxyz here')).not.toMatch(/sk-proj-abcdefghijklmnopqrstuvwxyz/);
  });
});
