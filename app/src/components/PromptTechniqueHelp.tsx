import React, { useEffect, useId, useState } from 'react';
import { PromptTechnique, UiLanguage } from '../types';
import { translations } from '../data/translations';

const WITH_AUTO: PromptTechnique[] = [
  'auto',
  'zero-shot',
  'few-shot',
  'chain-of-thought',
  'self-consistency',
  'prompt-chaining'
];

const WITHOUT_AUTO: PromptTechnique[] = WITH_AUTO.filter(id => id !== 'auto');

type PromptStudioCopy = (typeof translations)[UiLanguage]['promptStudio'];

export function techniqueHintText(t: PromptStudioCopy, id: PromptTechnique): string {
  if (id === 'auto') return t.techniqueAutoHint;
  if (id === 'zero-shot') return t.techniqueZeroShotHint;
  if (id === 'few-shot') return t.techniqueFewShotHint;
  if (id === 'chain-of-thought') return t.techniqueCotHint;
  if (id === 'self-consistency') return t.techniqueSelfConsistencyHint;
  return t.techniqueChainingHint;
}

export function techniqueLabelText(t: PromptStudioCopy, id: PromptTechnique): string {
  if (id === 'auto') return t.techniqueAuto;
  if (id === 'zero-shot') return t.techniqueZeroShot;
  if (id === 'few-shot') return t.techniqueFewShot;
  if (id === 'chain-of-thought') return t.techniqueCot;
  if (id === 'self-consistency') return t.techniqueSelfConsistency;
  return t.techniqueChaining;
}

export const PromptTechniqueHelp: React.FC<{
  uiLanguage: UiLanguage;
  includeAuto?: boolean;
  children: React.ReactNode;
}> = ({ uiLanguage, includeAuto = true, children }) => {
  const t = translations[uiLanguage].promptStudio;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const ids = includeAuto ? WITH_AUTO : WITHOUT_AUTO;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <span className="prompt-studio-label-row">
        {t.technique}
        <button
          type="button"
          className="prompt-studio-help-btn"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={t.techniqueHelp}
          onClick={() => setOpen(value => !value)}
        >
          ?
        </button>
      </span>
      {children}
      {open && (
        <div id={panelId} className="prompt-studio-help-panel" role="note">
          <p>{t.techniqueHelpIntro}</p>
          <ul>
            {ids.map(id => (
              <li key={id}>
                <strong>{techniqueLabelText(t, id)}</strong>
                {` — ${techniqueHintText(t, id)}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
};
