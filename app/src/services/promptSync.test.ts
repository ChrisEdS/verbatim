import { describe, expect, it } from 'vitest';
import { getPromptSyncAdapter, localPromptAdapter } from './promptSync';

describe('promptSync', () => {
  it('defaults to a local adapter with no cloud configuration', async () => {
    expect(getPromptSyncAdapter()).toBe(localPromptAdapter);
    await expect(localPromptAdapter.trace({ type: 'writer', model: 'gemini-3.1-flash-lite' })).resolves.toBeUndefined();
  });

  it('refuses to trace strings that look like API keys', async () => {
    await expect(
      localPromptAdapter.trace({ type: 'playground', model: 'AIzaSyDummyKeyValueLongEnough12345' })
    ).rejects.toThrow(/API key/);
    await expect(
      localPromptAdapter.trace({ type: 'playground', model: 'sk-ant-abcdefghijklmnopqrstuvwxyz' })
    ).rejects.toThrow(/API key/);
  });
});
