import React, { useState } from 'react';
import { UiLanguage } from '../types';
import { translations } from '../data/translations';
import { ChevronIcon, UndoIcon } from './Icons';

interface AiStyleResultBarProps {
  uiLanguage: UiLanguage;
  changes: string[];
  uncertainties: string[];
  onUndo?: () => void;
  canUndo?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const AiStyleResultBar: React.FC<AiStyleResultBarProps> = ({
  uiLanguage,
  changes,
  uncertainties,
  onUndo,
  canUndo,
  open,
  onOpenChange
}) => {
  const t = translations[uiLanguage].aiStyle;
  const [localOpen, setLocalOpen] = useState(false);
  const expanded = open ?? localOpen;
  const setExpanded = onOpenChange || setLocalOpen;
  const noteCount = changes.length + uncertainties.length;
  if (!noteCount && !canUndo) return null;

  return (
    <div className={`ai-style-report ${expanded ? 'is-open' : ''}`}>
      {noteCount > 0 && (
        <button
          type="button"
          className="ai-style-report-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronIcon size={14} down={expanded} />
          <span>{t.notesCount(noteCount)}</span>
          <small>{expanded ? t.notesHide : t.notesShow}</small>
        </button>
      )}
      {expanded && changes.length > 0 && (
        <div>
          <strong>{t.changes}</strong>
          <ul>
            {changes.map((item, index) => (
              <li key={`c-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {expanded && uncertainties.length > 0 && (
        <div>
          <strong>{t.uncertainties}</strong>
          <ul>
            {uncertainties.map((item, index) => (
              <li key={`u-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {onUndo && (
        <button
          type="button"
          className="btn-secondary"
          onClick={onUndo}
          disabled={!canUndo}
        >
          <UndoIcon size={14} />
          {t.undo}
        </button>
      )}
    </div>
  );
};
