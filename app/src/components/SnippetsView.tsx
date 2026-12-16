import React, { useState } from 'react';
import { UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { PlusIcon, TrashIcon } from './Icons';

export const SnippetsView: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { snippets, addSnippet, removeSnippet } = useDictation();
  const [trigger, setTrigger] = useState('');
  const [expansion, setExpansion] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    addSnippet(trigger, expansion);
    setTrigger('');
    setExpansion('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.snippetsTitle}</h1>
          <p>{t.snippetsSubtitle}</p>
        </div>
      </div>

      <form className="section-card stack-form" onSubmit={submit}>
        <input
          value={trigger}
          onChange={e => setTrigger(e.target.value)}
          placeholder={t.triggerPlaceholder}
        />
        <textarea
          value={expansion}
          onChange={e => setExpansion(e.target.value)}
          placeholder={t.expansionPlaceholder}
          rows={4}
        />
        <p className="entry-meta">{t.snippetHint}</p>
        <div>
          <button className="btn-primary" type="submit">
            <PlusIcon size={14} />
            {t.addSnippet}
          </button>
        </div>
      </form>

      <div className="section-card">
        {snippets.length === 0 ? (
          <p className="dictation-empty" style={{ padding: 0 }}>{t.emptySnippets}</p>
        ) : (
          <div className="entry-list">
            {snippets.map(snippet => (
              <div key={snippet.id} className="entry-row">
                <div>
                  <strong>{snippet.trigger}</strong>
                  <div className="entry-meta">{snippet.expansion}</div>
                </div>
                <button className="btn-icon" onClick={() => removeSnippet(snippet.id)} title={t.delete}>
                  <TrashIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
