import React, { useEffect, useState } from 'react';
import { AppSettings, DictationTone, LibraryPrompt, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { KLARTEXT_PROMPT_ID } from '../data/klartextLibraryPrompt';
import { useDictation } from '../context/DictationContext';
import { ModelField } from './ModelField';
import { modelForProvider } from '../data/aiProviders';
import { GeminiError, shortGeminiError, TokenUsage } from '../services/gemini';
import { loadAiStyleDraft } from '../services/aiStyle';
import { inputsForPrompt, runPlayground, seedFromKlartextDraft } from '../services/promptPlayground';

interface PromptPlaygroundProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
  prompt: LibraryPrompt | null;
  initialInputs?: Record<string, string>;
  onSaveAsTest?: (inputs: Record<string, string>, output: string) => void;
}

export const PromptPlayground: React.FC<PromptPlaygroundProps> = ({
  uiLanguage,
  settings,
  prompt,
  initialInputs,
  onSaveAsTest
}) => {
  const t = translations[uiLanguage].promptStudio;
  const tones = translations[uiLanguage].dictation;
  const { style } = useDictation();
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [model, setModel] = useState(modelForProvider(settings));
  const [output, setOutput] = useState('');
  const [usage, setUsage] = useState<TokenUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toneLabel = (id: DictationTone): string => {
    if (id === 'casual') return tones.toneCasual;
    if (id === 'very_casual') return tones.toneVeryCasual;
    if (id === 'excited') return tones.toneExcited;
    return tones.toneFormal;
  };

  useEffect(() => {
    if (!prompt) {
      setInputs({});
      setOutput('');
      return;
    }
    const draft = loadAiStyleDraft(style.tone);
    const seed = prompt.id === KLARTEXT_PROMPT_ID
      ? seedFromKlartextDraft({
          source: draft.source,
          level: draft.level,
          toneLabel: toneLabel(draft.tone),
          audience: draft.audience
        })
      : undefined;
    setInputs(inputsForPrompt(prompt, initialInputs, seed));
    setOutput('');
    setUsage(null);
    setModel(prompt.targetModel || modelForProvider(settings));
  }, [prompt?.id]);

  const run = async () => {
    if (!prompt || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await runPlayground({
        template: prompt.content,
        inputs,
        appSettings: settings,
        apiKey: settings.geminiApiKey,
        model: model || modelForProvider(settings)
      });
      setOutput(result.text);
      setUsage(result.usage);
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key === 'Enter') {
        event.preventDefault();
        void run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!prompt) {
    return (
      <div className="section-card prompt-studio-empty">
        <p className="dictation-empty" style={{ padding: 0 }}>{t.emptyPlayground}</p>
      </div>
    );
  }

  const names = Object.keys(inputs);

  return (
    <div className="section-card stack-form">
      <h3 className="section-title">{t.tryPlayground}</h3>
      <label>
        {t.targetModel}
        <ModelField
          settings={settings}
          value={model || modelForProvider(settings)}
          onChange={setModel}
          uiLanguage={uiLanguage}
        />
      </label>
      <h4 className="section-title">{t.variableFill}</h4>
      {names.length === 0 ? (
        <p className="entry-meta">—</p>
      ) : (
        names.map(name => (
          <label key={name}>
            {`{{${name}}}`}
            <textarea
              rows={2}
              value={inputs[name]}
              onChange={e => setInputs({ ...inputs, [name]: e.target.value })}
            />
          </label>
        ))
      )}
      {error && <p className="prompt-studio-error" role="alert">{error}</p>}
      <div className="page-header-actions" style={{ justifyContent: 'flex-start' }}>
        <button type="button" className="btn-primary" onClick={() => void run()} disabled={busy}>
          {busy ? t.running : t.run}
        </button>
        {onSaveAsTest && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onSaveAsTest(inputs, output)}
            disabled={!output.trim()}
          >
            {t.saveAsTest}
          </button>
        )}
      </div>
      {usage && (
        <p className="entry-meta">
          {t.tokenUsage}: {usage.totalTokens}
          {usage.estimated ? ` (${t.tokenEstimated})` : ''}
        </p>
      )}
      <h4 className="section-title">{t.resultOutput}</h4>
      {output ? (
        <pre className="prompt-studio-result">{output}</pre>
      ) : (
        <p className="entry-meta">{t.emptyPlayground}</p>
      )}
    </div>
  );
};
