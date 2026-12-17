import React, { useEffect, useRef, useState } from 'react';
import { AppSettings, PromptTechnique, PromptWriterDraft, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { CopyIcon, PromptStudioIcon, SparklesIcon } from './Icons';
import { GeminiModelSelect } from './GeminiModelSelect';
import { GeminiError, shortGeminiError, TokenUsage } from '../services/gemini';
import { loadWriterDraft, saveWriterDraft } from '../services/promptStudio';
import { runPromptWriter } from '../services/promptWriter';
import { DEFAULT_VARIANT_COUNT, EloRanking, runVariantElo } from '../services/promptElo';
import { loadPromptTests } from '../services/promptLibrary';

interface PromptWriterPanelProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
  onSaveToLibrary?: (draft: PromptWriterDraft) => void;
}

const TECHNIQUE_IDS: PromptTechnique[] = [
  'auto',
  'zero-shot',
  'few-shot',
  'chain-of-thought',
  'self-consistency',
  'prompt-chaining'
];

export const PromptWriterPanel: React.FC<PromptWriterPanelProps> = ({
  uiLanguage,
  settings,
  onSaveToLibrary
}) => {
  const t = translations[uiLanguage].promptStudio;
  const [draft, setDraft] = useState<PromptWriterDraft>(() => loadWriterDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [usage, setUsage] = useState<TokenUsage | null>(null);
  const [variantCount, setVariantCount] = useState(DEFAULT_VARIANT_COUNT);
  const [ranking, setRanking] = useState<EloRanking | null>(null);
  const saveTimer = useRef<number | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const persist = (next: PromptWriterDraft, immediate = false) => {
    setDraft(next);
    const write = () => {
      try {
        saveWriterDraft(next);
      } catch {
        /* quota: keep the in-memory draft */
      }
    };
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    if (immediate) {
      write();
      return;
    }
    saveTimer.current = window.setTimeout(write, 400);
  };

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, []);

  const techniqueLabel = (id: PromptTechnique): string => {
    if (id === 'auto') return t.techniqueAuto;
    if (id === 'zero-shot') return t.techniqueZeroShot;
    if (id === 'few-shot') return t.techniqueFewShot;
    if (id === 'chain-of-thought') return t.techniqueCot;
    if (id === 'self-consistency') return t.techniqueSelfConsistency;
    return t.techniqueChaining;
  };

  const generate = async () => {
    if (busy) return;
    if (!draft.task.trim()) {
      setError(t.needTask);
      return;
    }
    if (draft.mode === 'improve' && !draft.existingPrompt.trim()) {
      setError(t.needExisting);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { result, usage: nextUsage } = await runPromptWriter({
        draft,
        apiKey: settings.geminiApiKey,
        model: draft.targetModel || settings.geminiModel
      });
      persist({ ...draft, result }, true);
      setUsage(nextUsage);
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === 'needTask') setError(t.needTask);
      else if (code === 'needExisting') setError(t.needExisting);
      else {
        setError(
          shortGeminiError(err instanceof GeminiError || err instanceof Error ? err.message : String(err), uiLanguage)
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const runVariants = async () => {
    if (busy) return;
    if (!draft.task.trim()) {
      setError(t.needTask);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await runVariantElo({
        draft,
        count: variantCount,
        tests: loadPromptTests(),
        apiKey: settings.geminiApiKey,
        model: draft.targetModel || settings.geminiModel
      });
      setRanking(result);
      setUsage(result.usage);
      if (result.variants[0]) persist({ ...draft, result: { ...(draft.result || {
        prompt: result.variants[0].prompt,
        techniques: result.variants[0].techniques,
        variables: [],
        assumptions: [],
        weaknesses: []
      }), prompt: result.variants[0].prompt, techniques: result.variants[0].techniques } }, true);
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === 'tokenLimitReached') setError(t.tokenLimitReached);
      else {
        setError(
          shortGeminiError(err instanceof GeminiError || err instanceof Error ? err.message : String(err), uiLanguage)
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const copyPrompt = async () => {
    const text = draft.result?.prompt?.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError(uiLanguage === 'en' ? 'Copy failed.' : 'Kopieren fehlgeschlagen.');
    }
  };

  const saveDraftNow = () => {
    persist(draftRef.current, true);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1600);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void generate();
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (onSaveToLibrary && draftRef.current.result) onSaveToLibrary(draftRef.current);
        else saveDraftNow();
      } else if (event.key.toLowerCase() === 'c' && event.shiftKey) {
        event.preventDefault();
        void copyPrompt();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // generate/copy close over draft; re-bind when draft identity changes
  });

  return (
    <div className="prompt-studio-writer">
      <div className="section-card stack-form">
        <div className="prompt-studio-mode">
          <button
            type="button"
            className={`tab-btn ${draft.mode === 'write' ? 'active' : ''}`}
            onClick={() => persist({ ...draft, mode: 'write' })}
          >
            {t.modeWrite}
          </button>
          <button
            type="button"
            className={`tab-btn ${draft.mode === 'improve' ? 'active' : ''}`}
            onClick={() => persist({ ...draft, mode: 'improve' })}
          >
            {t.modeImprove}
          </button>
        </div>

        <label>
          {t.taskLabel}
          <textarea
            rows={4}
            value={draft.task}
            onChange={e => persist({ ...draft, task: e.target.value })}
            placeholder={t.taskPlaceholder}
          />
        </label>

        {draft.mode === 'improve' && (
          <label>
            {t.existingPromptLabel}
            <textarea
              rows={8}
              value={draft.existingPrompt}
              onChange={e => persist({ ...draft, existingPrompt: e.target.value })}
              placeholder={t.existingPromptPlaceholder}
            />
          </label>
        )}

        <div className="prompt-studio-filters">
          <label>
            {t.targetModel}
            <GeminiModelSelect
              value={draft.targetModel || settings.geminiModel}
              onChange={model => persist({ ...draft, targetModel: model })}
              uiLanguage={uiLanguage}
            />
          </label>
          <label>
            {t.technique}
            <select
              value={draft.technique}
              onChange={e => persist({ ...draft, technique: e.target.value as PromptTechnique })}
            >
              {TECHNIQUE_IDS.map(id => (
                <option key={id} value={id}>
                  {techniqueLabel(id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.tone}
            <input
              value={draft.tone}
              onChange={e => persist({ ...draft, tone: e.target.value })}
              placeholder={t.tonePlaceholder}
            />
          </label>
          <label>
            {t.outputFormat}
            <input
              value={draft.outputFormat}
              onChange={e => persist({ ...draft, outputFormat: e.target.value })}
              placeholder={t.outputFormatPlaceholder}
            />
          </label>
        </div>
        <p className="entry-meta">{t.targetModelHint}</p>

        <label>
          {t.examples}
          <textarea
            rows={4}
            value={draft.examples}
            onChange={e => persist({ ...draft, examples: e.target.value })}
            placeholder={t.examplesPlaceholder}
          />
        </label>

        {error && (
          <p className="prompt-studio-error" role="alert">
            {error}
          </p>
        )}

        <div className="page-header-actions" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn-primary" onClick={() => void generate()} disabled={busy}>
            <SparklesIcon size={14} />
            {busy ? t.generating : t.generate}
          </button>
          <button type="button" className="btn-secondary" onClick={() => void copyPrompt()} disabled={!draft.result}>
            <CopyIcon size={14} />
            {copied ? t.copied : t.copyPrompt}
          </button>
          {onSaveToLibrary && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onSaveToLibrary(draft)}
              disabled={!draft.result}
            >
              {saved ? t.saved : t.saveToLibrary}
            </button>
          )}
          <label className="prompt-studio-check">
            {t.variantCount}
            <input
              type="number"
              min={2}
              max={8}
              value={variantCount}
              onChange={e => setVariantCount(Math.min(8, Math.max(2, Number(e.target.value) || DEFAULT_VARIANT_COUNT)))}
              style={{ width: '4rem' }}
            />
          </label>
          <button type="button" className="btn-secondary" onClick={() => void runVariants()} disabled={busy}>
            {t.variants}
          </button>
        </div>
      </div>

      {draft.result ? (
        <div className="section-card stack-form">
          <h2 className="section-title">{t.resultPrompt}</h2>
          <pre className="prompt-studio-result">{draft.result.prompt}</pre>
          {usage && (
            <p className="entry-meta">
              {t.tokenUsage}: {usage.totalTokens}
              {usage.estimated ? ` (${t.tokenEstimated})` : ''}
            </p>
          )}

          <h3 className="section-title">{t.resultTechniques}</h3>
          <ul>
            {draft.result.techniques.map(item => (
              <li key={`${item.id}-${item.reason}`}>
                <strong>{techniqueLabel(item.id)}</strong> — {item.reason}
              </li>
            ))}
          </ul>

          <h3 className="section-title">{t.resultVariables}</h3>
          {draft.result.variables.length === 0 ? (
            <p className="entry-meta">—</p>
          ) : (
            <ul>
              {draft.result.variables.map(item => (
                <li key={item.name}>
                  <code>{`{{${item.name}}}`}</code>
                  {item.description ? ` — ${item.description}` : ''}
                </li>
              ))}
            </ul>
          )}

          <h3 className="section-title">{t.resultAssumptions}</h3>
          {draft.result.assumptions.length === 0 ? (
            <p className="entry-meta">—</p>
          ) : (
            <ul>
              {draft.result.assumptions.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}

          {draft.mode === 'improve' && draft.result.weaknesses.length > 0 && (
            <>
              <h3 className="section-title">{t.resultWeaknesses}</h3>
              <ul>
                {draft.result.weaknesses.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </>
          )}

          {ranking && (
            <>
              <h3 className="section-title">{t.ranking}</h3>
              <p className="entry-meta">
                {t.tokenUsage}: {ranking.usage.totalTokens}
                {ranking.usage.estimated ? ` (${t.tokenEstimated})` : ''}
              </p>
              <ol>
                {ranking.variants.map(item => (
                  <li key={item.id}>
                    {item.id} · {t.elo} {Math.round(item.rating)} · {item.wins}/{item.losses}/{item.ties}
                  </li>
                ))}
              </ol>
              <ul>
                {ranking.matches.map(match => (
                  <li key={`${match.a}-${match.b}`}>
                    {match.a} vs {match.b}: {match.winner === 'tie' ? t.judgeTie : `${t.judgeWinner} ${match.winner}`} — {match.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <div className="section-card prompt-studio-empty">
          <p className="dictation-empty" style={{ padding: 0 }}>
            <PromptStudioIcon size={16} /> {t.emptyWriter}
          </p>
        </div>
      )}
    </div>
  );
};
