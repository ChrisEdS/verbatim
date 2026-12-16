import React from 'react';
import { CallParticipant, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { PlusIcon, TrashIcon } from './Icons';

interface ParticipantEditorProps {
  value: CallParticipant[];
  onChange: (next: CallParticipant[]) => void;
  uiLanguage?: UiLanguage;
}

function emptyRow(): CallParticipant {
  return { name: '', role: '' };
}

export const ParticipantEditor: React.FC<ParticipantEditorProps> = ({
  value,
  onChange,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage].newCall;
  const rows = value.length > 0 ? value : [emptyRow()];

  const updateRow = (index: number, patch: Partial<CallParticipant>) => {
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    onChange(next);
  };

  const removeRow = (index: number) => {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length ? next : [emptyRow()]);
  };

  return (
    <div>
      <div className="participant-head">
        <span>{t.participantName}</span>
        <span>{t.participantRole}</span>
      </div>
      {rows.map((row, index) => (
        <div className="participant-row" key={index}>
          <input
            type="text"
            placeholder={t.participantNamePlaceholder}
            value={row.name}
            onChange={e => updateRow(index, { name: e.target.value })}
            aria-label={t.participantName}
          />
          <input
            type="text"
            placeholder={t.participantRolePlaceholder}
            value={row.role || ''}
            onChange={e => updateRow(index, { role: e.target.value })}
            aria-label={t.participantRole}
          />
          <button
            type="button"
            className="btn-icon"
            onClick={() => removeRow(index)}
            title={t.removeParticipant}
            disabled={rows.length === 1 && !row.name && !row.role}
          >
            <TrashIcon size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-secondary participant-add"
        onClick={() => onChange([...rows, emptyRow()])}
      >
        <PlusIcon size={14} />
        {t.addParticipant}
      </button>
    </div>
  );
};
