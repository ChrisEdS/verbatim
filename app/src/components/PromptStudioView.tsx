import React, { useMemo, useState } from 'react';
import { AppSettings, PromptStudioTab, PromptWriterDraft, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { PromptStudioIcon } from './Icons';
import { isPromptStudioTab } from '../services/promptStudio';
import { PromptWriterPanel } from './PromptWriterPanel';
import { PromptLibraryPanel } from './PromptLibraryPanel';

interface PromptStudioViewProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
}

export const PromptStudioView: React.FC<PromptStudioViewProps> = ({ uiLanguage, settings }) => {
  const t = translations[uiLanguage].promptStudio;
  const [tab, setTab] = useState<PromptStudioTab>('writer');
  const [incomingWriter, setIncomingWriter] = useState<PromptWriterDraft | null>(null);
  const isMac = useMemo(
    () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform),
    []
  );

  const tabs: Array<{ id: PromptStudioTab; label: string }> = [
    { id: 'writer', label: t.tabWriter },
    { id: 'library', label: t.tabLibrary },
    { id: 'tests', label: t.tabTests }
  ];

  const emptyText = t.emptyTests;

  return (
    <div className="prompt-studio">
      <div className="page-header">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <p className="prompt-studio-shortcuts">{isMac ? t.shortcuts : t.shortcutsWin}</p>
      </div>

      <div className="tabs-container" role="tablist" aria-label={t.title}>
        {tabs.map(item => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab-btn ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.id === 'writer' ? <PromptStudioIcon size={16} /> : null}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {tab === 'writer' ? (
        <PromptWriterPanel
          uiLanguage={uiLanguage}
          settings={settings}
          onSaveToLibrary={draft => {
            setIncomingWriter(draft);
            setTab('library');
          }}
        />
      ) : tab === 'library' ? (
        <PromptLibraryPanel
          uiLanguage={uiLanguage}
          settings={settings}
          incomingWriterDraft={incomingWriter}
          onIncomingConsumed={() => setIncomingWriter(null)}
        />
      ) : (
        <div className="section-card prompt-studio-empty" role="tabpanel">
          <p className="dictation-empty" style={{ padding: 0 }}>
            {emptyText}
          </p>
        </div>
      )}
    </div>
  );
};

export function parsePromptStudioTab(value: string | null): PromptStudioTab {
  return isPromptStudioTab(value) ? value : 'writer';
}
