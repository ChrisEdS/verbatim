import { LibraryPrompt, PromptVersion } from '../types';
import { TokenUsage } from './gemini';
import { loadPromptLibrary } from './promptLibrary';

export type PromptTraceKind = 'writer' | 'playground' | 'judge';

export interface PromptTraceEvent {
  type: PromptTraceKind;
  model?: string;
  usage?: TokenUsage;
  promptId?: string;
}

export interface PromptSyncAdapter {
  pull(): Promise<LibraryPrompt[]>;
  push(prompt: LibraryPrompt, version: PromptVersion): Promise<void>;
  trace(event: PromptTraceEvent): Promise<void>;
}

function assertNoSecrets(value: unknown): void {
  const text = JSON.stringify(value || {});
  if (
    /AIza[0-9A-Za-z_-]{10,}/.test(text) ||
    /x-goog-api-key/i.test(text) ||
    /sk-ant-[A-Za-z0-9_-]{8,}/.test(text) ||
    /sk-[A-Za-z0-9_-]{8,}/.test(text)
  ) {
    throw new Error('Refusing to sync or trace a payload that looks like an API key.');
  }
}

export const localPromptAdapter: PromptSyncAdapter = {
  async pull() {
    return loadPromptLibrary();
  },
  async push(prompt, version) {
    assertNoSecrets({ id: prompt.id, version: version.id });
  },
  async trace(event) {
    assertNoSecrets({ type: event.type, model: event.model, promptId: event.promptId, usage: event.usage });
  }
};

export function getPromptSyncAdapter(): PromptSyncAdapter {
  return localPromptAdapter;
}
