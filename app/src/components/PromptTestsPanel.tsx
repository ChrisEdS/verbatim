import React, { useMemo, useState } from 'react';
import { AppSettings, LibraryPrompt, PromptTestCase, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { PlusIcon, TrashIcon } from './Icons';
import {
  loadPromptLibrary,
  loadPromptTests,
  savePromptTests
} from '../services/promptLibrary';
import { createTestCase, runPlayground } from '../services/promptPlayground';
import {
  DEFAULT_TOKEN_LIMIT,
  loadPromptStudioSettings,
  savePromptStudioSettings
} from '../services/promptStudio';
import { PromptPlayground } from './PromptPlayground';
import { addTokenUsage, EMPTY_TOKEN_USAGE, GeminiError, shortGeminiError, TokenUsage } from '../services/gemini';

interface PromptTestsPanelProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
}

export const PromptTestsPanel: React.FC<PromptTestsPanelProps> = ({ uiLanguage, settings }) => {
  const t = translations[uiLanguage].promptStudio;
  const [prompts] = useState<LibraryPrompt[]>(() => loadPromptLibrary());
  const [tests, setTests] = useState<PromptTestCase[]>(() => loadPromptTests());
  const [selectedId, setSelectedId] = useState<string | null>(tests[0]?.id || null);
  const [promptId, setPromptId] = useState(prompts[0]?.id || '');
  const [studio, setStudio] = useState(() => loadPromptStudioSettings());
  const [runUsage, setRunUsage] = useState<TokenUsage>(EMPTY_TOKEN_USAGE);
  const [runError, setRunError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outputs, setOutputs] = useState<Record<string, string>>({});

  const selected = tests.find(item => item.id === selectedId) || null;
  const activePrompt = useMemo(
    () => prompts.find(item => item.id === (selected?.promptId || promptId)) || prompts[0] || null,
    [prompts, selected, promptId]
  );

  const persistTests = (next: PromptTestCase[]) => {
    setTests(next);
    try {
      savePromptTests(next);
    } catch {
      /* quota */
    }
  };

  const persistLimit = (tokenLimitPerRun: number) => {
    const next = { ...studio, tokenLimitPerRun };
    setStudio(next);
    try {
      savePromptStudioSettings(next);
    } catch {
      /* quota */
    }
  };

  const addCase = () => {
    const created = createTestCase({
      promptId: activePrompt?.id,
      name: t.newTestCase,
      inputs: {}
    });
    persistTests([created, ...tests]);
    setSelectedId(created.id);
  };

  const patchSelected = (patch: Partial<PromptTestCase>) => {
    if (!selected) return;
    persistTests(tests.map(item => (item.id === selected.id ? { ...item, ...patch } : item)));
  };

  const removeSelected = () => {
    if (!selected) return;
    const next = tests.filter(item => item.id !== selected.id);
    persistTests(next);
    setSelectedId(next[0]?.id || null);
  };

  const saveFromPlayground = (inputs: Record<string, string>, output: string) => {
    const created = createTestCase({
      promptId: activePrompt?.id,
      name: `${activePrompt?.title || t.newTestCase}`,
      inputs,
      expected: output
    });
    persistTests([created, ...tests]);
    setSelectedId(created.id);
  };

  const runAll = async () => {
    if (!activePrompt || busy) return;
    setBusy(true);
    setRunError(null);
    let used = EMPTY_TOKEN_USAGE;
    const nextOutputs: Record<string, string> = {};
    try {
      for (const test of tests.filter(item => !item.promptId || item.promptId === activePrompt.id)) {
        const result = await runPlayground({
          template: activePrompt.content,
          inputs: test.inputs,
          apiKey: settings.geminiApiKey,
          model: activePrompt.targetModel || settings.geminiModel,
          used
        });
        used = addTokenUsage(used, result.usage);
        nextOutputs[test.id] = result.text;
        setRunUsage(used);
        if (used.totalTokens >= studio.tokenLimitPerRun) {
          setRunError(t.tokenLimitReached);
          break;
        }
      }
      setOutputs(nextOutputs);
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === 'tokenLimitReached') setRunError(t.tokenLimitReached);
      else {
        setRunError(
          shortGeminiError(err instanceof GeminiError || err instanceof Error ? err.message : String(err), uiLanguage)
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="prompt-studio-tests prompt-studio-grid">
      <div className="section-card stack-form">
        <div className="page-header-actions" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn-primary" onClick={addCase}>
            <PlusIcon size={14} />
            {t.newTestCase}
          </button>
          <button type="button" className="btn-secondary" onClick={() => void runAll()} disabled={busy || !tests.length}>
            {busy ? t.running : t.run}
          </button>
        </div>
        <label>
          {t.tokenLimit}
          <input
            type="number"
            min={100}
            value={studio.tokenLimitPerRun}
            onChange={e => persistLimit(Math.max(100, Number(e.target.value) || DEFAULT_TOKEN_LIMIT))}
          />
        </label>
        <p className="entry-meta">
          {t.tokenUsage}: {runUsage.totalTokens}
          {runUsage.estimated ? ` (${t.tokenEstimated})` : ''}
        </p>
        {runError && <p className="prompt-studio-error" role="alert">{runError}</p>}
        {tests.length === 0 ? (
          <p className="dictation-empty" style={{ padding: 0 }}>{t.emptyTests}</p>
        ) : (
          <div className="prompt-studio-list">
            {tests.map(test => (
              <button
                key={test.id}
                type="button"
                className={`prompt-studio-list-item ${test.id === selectedId ? 'active' : ''}`}
                onClick={() => setSelectedId(test.id)}
              >
                <strong>{test.name}</strong>
                <span>{test.promptId || '—'}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="stack-form">
        {selected ? (
          <div className="section-card stack-form">
            <label>
              {t.testName}
              <input value={selected.name} onChange={e => patchSelected({ name: e.target.value })} />
            </label>
            <label>
              {t.filterAll}
              <select
                value={selected.promptId || promptId}
                onChange={e => {
                  setPromptId(e.target.value);
                  patchSelected({ promptId: e.target.value });
                }}
              >
                {prompts.map(prompt => (
                  <option key={prompt.id} value={prompt.id}>{prompt.title || t.untitled}</option>
                ))}
              </select>
            </label>
            <label>
              {t.testExpected}
              <textarea
                rows={4}
                value={selected.expected || ''}
                onChange={e => patchSelected({ expected: e.target.value })}
              />
            </label>
            <button type="button" className="btn-secondary" onClick={removeSelected}>
              <TrashIcon size={14} />
              {t.delete}
            </button>
            {outputs[selected.id] && (
              <pre className="prompt-studio-result">{outputs[selected.id]}</pre>
            )}
          </div>
        ) : (
          <div className="section-card prompt-studio-empty">
            <p className="dictation-empty" style={{ padding: 0 }}>{t.emptyTests}</p>
          </div>
        )}
        <PromptPlayground
          uiLanguage={uiLanguage}
          settings={settings}
          prompt={activePrompt}
          initialInputs={selected?.inputs}
          onSaveAsTest={saveFromPlayground}
        />
      </div>
    </div>
  );
};
