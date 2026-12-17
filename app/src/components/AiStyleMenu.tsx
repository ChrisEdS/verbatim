import React from 'react';
import { AiStyleLevel, UiLanguage } from '../types';
import { translations } from '../data/translations';

const LEVELS: AiStyleLevel[] = [1, 2, 3];

interface AiStyleMenuProps {
  uiLanguage: UiLanguage;
  level: AiStyleLevel;
  onLevel: (level: AiStyleLevel) => void;
  audience: string;
  onAudience: (value: string) => void;
  busy?: boolean;
  disabled?: boolean;
  onRun: () => void;
}

export const AiStyleMenu: React.FC<AiStyleMenuProps> = ({
  uiLanguage,
  level,
  onLevel,
  audience,
  onAudience,
  busy,
  disabled,
  onRun
}) => {
  const t = translations[uiLanguage].aiStyle;
  const detail = translations[uiLanguage].callDetail;
  const labels: Record<AiStyleLevel, { label: string; hint: string }> = {
    1: { label: t.level1, hint: t.level1Hint },
    2: { label: t.level2, hint: t.level2Hint },
    3: { label: t.level3, hint: t.level3Hint }
  };

  return (
    <div className="ai-style-menu" role="menu">
      <strong>{detail.stripAiTitle}</strong>
      <p>{detail.stripAiHint}</p>
      {LEVELS.map(id => (
        <button
          key={id}
          type="button"
          role="menuitem"
          className={level === id ? 'is-active' : ''}
          onClick={() => onLevel(id)}
          disabled={busy}
        >
          <span>{labels[id].label}</span>
          <small>{labels[id].hint}</small>
        </button>
      ))}
      <label className="ai-style-audience">
        <span>{t.audience}</span>
        <input
          type="text"
          value={audience}
          onChange={e => onAudience(e.target.value)}
          placeholder={t.audiencePlaceholder}
          aria-label={t.audience}
          disabled={busy}
        />
      </label>
      <button
        type="button"
        className="btn-primary ai-style-menu-run"
        onClick={onRun}
        disabled={busy || disabled}
      >
        {busy ? detail.stripAiBusy : detail.stripAiRun}
      </button>
    </div>
  );
};
