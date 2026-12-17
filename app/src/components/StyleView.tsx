import React, { useMemo } from 'react';
import { DictationCleanup, DictationTone, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { applyLocalCleanup, CLEANUP_PREVIEW_SAMPLES, MEDIUM_PREVIEW_SAMPLES, STYLE_PREVIEW_SAMPLES } from '../services/dictation';

const TONE_IDS: DictationTone[] = ['formal', 'casual', 'very_casual', 'excited'];
const CLEANUP_IDS: DictationCleanup[] = ['none', 'light', 'medium'];

export const StyleView: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { style, updateStyle } = useDictation();
  const sample = STYLE_PREVIEW_SAMPLES[uiLanguage];
  const cleanupSample = CLEANUP_PREVIEW_SAMPLES[uiLanguage];
  const mediumSample = MEDIUM_PREVIEW_SAMPLES[uiLanguage];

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

  const tonePreviews = useMemo(() => {
    return Object.fromEntries(
      TONE_IDS.map(tone => [
        tone,
        applyLocalCleanup(sample, {
          dictionary: [],
          snippets: [],
          style: { tone, cleanup: 'light' },
          language: uiLanguage
        })
      ])
    ) as Record<DictationTone, string>;
  }, [sample, uiLanguage]);

  const cleanupPreviews = useMemo(() => {
    return Object.fromEntries(
      CLEANUP_IDS.map(cleanup => [
        cleanup,
        applyLocalCleanup(cleanup === 'medium' ? mediumSample : cleanupSample, {
          dictionary: [],
          snippets: [],
          style: { tone: style.tone, cleanup: cleanup === 'none' ? 'none' : 'light' },
          language: uiLanguage
        })
      ])
    ) as Record<DictationCleanup, string>;
  }, [cleanupSample, mediumSample, style.tone, uiLanguage]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.styleTitle}</h1>
          <p>{t.styleSubtitle}</p>
        </div>
      </div>

      <div className="style-cards">
        {tones.map(tone => (
          <button
            key={tone.id}
            type="button"
            className={`style-card ${style.tone === tone.id ? 'active' : ''}`}
            aria-pressed={style.tone === tone.id}
            onClick={() => updateStyle({ tone: tone.id })}
          >
            <strong>{tone.label}</strong>
            <span>{tone.hint}</span>
            <div className="preview-box">{tonePreviews[tone.id]}</div>
          </button>
        ))}
      </div>

      <h3 className="section-title style-section-title">{t.cleanupTitle}</h3>
      <div className="style-cards style-cards-cleanup">
          {cleanups.map(item => (
            <button
              key={item.id}
              type="button"
              className={`style-card ${style.cleanup === item.id ? 'active' : ''}`}
              aria-pressed={style.cleanup === item.id}
              onClick={() => updateStyle({ cleanup: item.id })}
            >
              <strong>{item.label}</strong>
              <span>{item.hint}</span>
              <div className="preview-box">{cleanupPreviews[item.id]}</div>
            </button>
          ))}
        </div>
    </div>
  );
};
