import React from 'react';
import { UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { MicIcon } from './Icons';

export const DictationBar: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { isRecording, isPolishing, liveText, stopRecording } = useDictation();

  if (!isRecording && !isPolishing) return null;

  return (
    <div className="dictation-bar" role="status">
      <span className="rec-pulse" />
      <MicIcon size={16} />
      <div>
        <strong>{isRecording ? t.recording : t.polishing}</strong>
        <div style={{ fontSize: '0.75rem', opacity: 0.8, maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {liveText || t.releaseToInsert}
        </div>
      </div>
      <span className="kbd">Fn</span>
      {isRecording && (
        <button className="btn-primary" onClick={stopRecording} style={{ background: '#fff' }}>
          {t.stop}
        </button>
      )}
    </div>
  );
};
