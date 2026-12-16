import React, { useMemo } from 'react';
import { DictationCleanup, DictationTone, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { applyLocalCleanup, STYLE_PREVIEW_SAMPLES } from '../services/dictation';

export const StyleView: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { style, updateStyle, dictionary, snippets } = useDictation();

  const tones: Array<{ id: DictationTone; label: string; hint: string }> = [
    { id: 'formal', label: t.toneFormal, hint: t.toneFormalHint },
    { id: 'casual', label: t.toneCasual, hint: t.toneCasualHint },
    { id: 'very_casual', label: t.toneVeryCasual, hint: t.toneVeryCasualHint },
    { id: 'excited', label: t.toneExcited, hint: t.toneExcitedHint }
  ];

  const cleanups: Array<{ id: DictationCleanup; label: string; hint: string }> = [
    { id: 'none', label: t.cleanupNone, hint: t.cleanupNoneHint },
    { id: 'light', label: t.cleanupLight, hint: t.cleanupLightHint },
    { id: 'medium', label: t.cleanupMedium, hint: t.cleanupMediumHint }
  ];

  const preview = useMemo(
    () =>
      applyLocalCleanup(STYLE_PREVIEW_SAMPLES[uiLanguage], {
        dictionary,
        snippets,
        style,
        language: uiLanguage
      }),
    [dictionary, snippets, style, uiLanguage]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.styleTitle}</h1>
          <p>{t.styleSubtitle}</p>
        </div>
      </div>

      <div className="section-card">
        <h3 className="section-title">{t.styleTitle}</h3>
        <div className="style-grid">
          {tones.map(tone => (
            <button
              key={tone.id}
              className={`style-option ${style.tone === tone.id ? 'active' : ''}`}
              onClick={() => updateStyle({ tone: tone.id })}
            >
              <strong>{tone.label}</strong>
              <span>{tone.hint}</span>
            </button>
          ))}
        </div>

        <h3 className="section-title">{t.cleanupTitle}</h3>
        <div className="style-grid">
          {cleanups.map(item => (
            <button
              key={item.id}
              className={`style-option ${style.cleanup === item.id ? 'active' : ''}`}
              onClick={() => updateStyle({ cleanup: item.id })}
            >
              <strong>{item.label}</strong>
              <span>{item.hint}</span>
            </button>
          ))}
        </div>

        <h3 className="section-title">{t.preview}</h3>
        <div className="preview-box">{preview}</div>
      </div>
    </div>
  );
};
