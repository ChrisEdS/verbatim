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
import { extractVariables } from '../services/promptWriter';
import {
  DEFAULT_TOKEN_LIMIT,
  loadPromptStudioSettings,
  savePromptStudioSettings
} from '../services/promptStudio';
import { addTokenUsage, EMPTY_TOKEN_USAGE, GeminiError, shortGeminiError, TokenUsage } from '../services/gemini';
import { modelForProvider } from '../data/aiProviders';

interface PromptTestsPanelProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
}

function summarizeInputs(inputs: Record<string, string>): string {
  const parts = Object.entries(inputs)
    .filter(([, value]) => value.trim())
    .map(([key, value]) => `${key}: ${value.replace(/\s+/g, ' ').slice(0, 32)}`);
  return parts.length ? parts.join(' · ') : '—';
}

function truncate(value: string | undefined, max = 72): string {
  const text = (value || '').replace(/\s+/g, ' ').trim();
  if (!text) return '—';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export const PromptTestsPanel: React.FC<PromptTestsPanelProps> = ({ uiLanguage, settings }) => {
  const t = translations[uiLanguage].promptStudio;
  const [prompts] = useState<LibraryPrompt[]>(() => loadPromptLibrary());
  const [tests, setTests] = useState<PromptTestCase[]>(() => loadPromptTests());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [promptId, setPromptId] = useState(prompts[0]?.id || '');
  const [studio, setStudio] = useState(() => loadPromptStudioSettings());
  const [runUsage, setRunUsage] = useState<TokenUsage>(EMPTY_TOKEN_USAGE);
  const [runError, setRunError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outputs, setOutputs] = useState<Record<string, string>>({});

  const activePrompt = useMemo(
    () => prompts.find(item => item.id === promptId) || prompts[0] || null,
    [prompts, promptId]
  );
  const visibleTests = tests.filter(item => !item.promptId || item.promptId === (activePrompt?.id || promptId));
  const selected = visibleTests.find(item => item.id === selectedId) || null;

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
    setSelectedId(next.find(item => !item.promptId || item.promptId === activePrompt?.id)?.id || null);
  };

  const runAll = async () => {
    if (!activePrompt || busy) return;
    setBusy(true);
    setRunError(null);
    let used = EMPTY_TOKEN_USAGE;
    const nextOutputs: Record<string, string> = {};
    try {
      for (const test of visibleTests) {
        const result = await runPlayground({
          template: activePrompt.content,
          inputs: test.inputs,
          appSettings: settings,
          apiKey: settings.geminiApiKey,
          model: activePrompt.targetModel || modelForProvider(settings),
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

  const variableNames = Array.from(new Set([
    ...(activePrompt ? extractVariables(activePrompt.content) : []),
    ...Object.keys(selected?.inputs || {})
  ]));

  return (
    <div className="prompt-studio-tests stack-form">
      <div className="section-card stack-form">
        <div className="prompt-studio-tests-toolbar">
          <label className="prompt-studio-prompt-picker">
            {t.promptPicker}
            <select
              value={activePrompt?.id || ''}
              onChange={e => {
                setPromptId(e.target.value);
                setSelectedId(null);
              }}
            >
              {prompts.length === 0 ? (
                <option value="">{t.noSelection}</option>
              ) : (
                prompts.map(prompt => (
                  <option key={prompt.id} value={prompt.id}>{prompt.title || t.untitled}</option>
                ))
              )}
            </select>
          </label>
          <div className="page-header-actions" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn-secondary" onClick={addCase} disabled={!activePrompt}>
              <PlusIcon size={14} />
              {t.newTestCase}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void runAll()}
              disabled={busy || !visibleTests.length || !activePrompt}
            >
              {busy ? t.running : t.runAll}
            </button>
          </div>
        </div>
        <p className="entry-meta">
          {t.tokenUsage}: {runUsage.totalTokens}
          {runUsage.estimated ? ` (${t.tokenEstimated})` : ''}
        </p>
        <details className="prompt-studio-details prompt-studio-details-compact">
          <summary>{t.testSettings}</summary>
          <label>
            {t.tokenLimit}
            <input
              type="number"
              min={100}
              value={studio.tokenLimitPerRun}
              onChange={e => persistLimit(Math.max(100, Number(e.target.value) || DEFAULT_TOKEN_LIMIT))}
            />
          </label>
        </details>
        {runError && <p className="prompt-studio-error" role="alert">{runError}</p>}
        {visibleTests.length === 0 ? (
          <p className="dictation-empty" style={{ padding: 0 }}>{t.emptyTests}</p>
        ) : (
          <div className="prompt-studio-table-wrap">
            <table className="prompt-studio-table">
              <thead>
                <tr>
                  <th>{t.testName}</th>
                  <th>{t.testInputs}</th>
                  <th>{t.testExpected}</th>
                  <th>{t.lastOutput}</th>
                </tr>
              </thead>
              <tbody>
                {visibleTests.map(test => (
                  <tr
                    key={test.id}
                    className={test.id === selectedId ? 'active' : ''}
                    tabIndex={0}
                    onClick={() => setSelectedId(test.id)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedId(test.id);
                      }
                    }}
                  >
                    <td>{test.name || t.untitled}</td>
                    <td>{summarizeInputs(test.inputs)}</td>
                    <td>{truncate(test.expected)}</td>
                    <td>{truncate(outputs[test.id])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="section-card stack-form">
          <label>
            {t.testName}
            <input value={selected.name} onChange={e => patchSelected({ name: e.target.value })} />
          </label>
          <div className="stack-form">
            <h3 className="section-title">{t.testInputs}</h3>
            {variableNames.length === 0 ? (
              <p className="entry-meta">—</p>
            ) : (
              variableNames.map(name => (
                <label key={name}>
                  {`{{${name}}}`}
                  <textarea
                    rows={2}
                    value={selected.inputs[name] || ''}
                    onChange={e => patchSelected({ inputs: { ...selected.inputs, [name]: e.target.value } })}
                  />
                </label>
              ))
            )}
          </div>
          <label>
            {t.testExpected}
            <textarea
              rows={4}
              value={selected.expected || ''}
              onChange={e => patchSelected({ expected: e.target.value })}
            />
          </label>
          {outputs[selected.id] && (
            <>
              <h3 className="section-title">{t.lastOutput}</h3>
              <pre className="prompt-studio-result">{outputs[selected.id]}</pre>
            </>
          )}
          <button type="button" className="btn-secondary" onClick={removeSelected}>
            <TrashIcon size={14} />
            {t.delete}
          </button>
        </div>
      )}
    </div>
  );
};
