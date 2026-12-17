import React from 'react';
import { AppSettings } from '../types';
import { defaultModelForProvider, normalizeAiProvider } from '../data/aiProviders';
import { UiLanguage } from '../data/translations';
import { GeminiModelSelect } from './GeminiModelSelect';

interface ModelFieldProps {
  settings?: AppSettings;
  value?: string;
  onChange: (model: string) => void;
  uiLanguage?: UiLanguage;
  compact?: boolean;
}

export const ModelField: React.FC<ModelFieldProps> = ({
  settings,
  value,
  onChange,
  uiLanguage = 'de',
  compact = false
}) => {
  const provider = normalizeAiProvider(settings?.aiProvider);
  if (provider === 'gemini-cli' || provider === 'gemini-api') {
    return (
      <GeminiModelSelect
        value={value}
        onChange={onChange}
        uiLanguage={uiLanguage}
        compact={compact}
      />
    );
  }
  return (
    <input
      className={compact ? 'todo-inline-input' : undefined}
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      placeholder={defaultModelForProvider(provider)}
      aria-label={uiLanguage === 'en' ? 'Model' : 'Modell'}
      style={
        compact
          ? { fontFamily: 'var(--font-mono)', fontSize: '0.75rem', maxWidth: '16rem' }
          : { width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }
      }
    />
  );
};
