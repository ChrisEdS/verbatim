import React from 'react';
import { GEMINI_CLI_MODELS, geminiModelOptions } from '../data/geminiModels';
import { UiLanguage } from '../data/translations';

interface GeminiModelSelectProps {
  value?: string;
  onChange: (model: string) => void;
  uiLanguage?: UiLanguage;
  compact?: boolean;
}

export const GeminiModelSelect: React.FC<GeminiModelSelectProps> = ({
  value,
  onChange,
  uiLanguage = 'de',
  compact = false
}) => {
  const { value: selected, options } = geminiModelOptions(value);
  const meta = GEMINI_CLI_MODELS.find(model => model.id === selected);
  const hint = uiLanguage === 'en' ? meta?.hintEn : meta?.hintDe;

  return (
    <select
      className={compact ? 'todo-inline-input' : undefined}
      value={selected}
      onChange={e => onChange(e.target.value)}
      aria-label={uiLanguage === 'en' ? 'Gemini model' : 'Gemini-Modell'}
      title={hint || selected}
      style={compact
        ? { fontFamily: 'var(--font-mono)', fontSize: '0.75rem', maxWidth: '16rem' }
        : { width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
    >
      {options.map(model => (
        <option key={model.id} value={model.id}>
          {compact ? model.id : model.label}
        </option>
      ))}
    </select>
  );
};
