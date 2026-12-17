import React, { useEffect, useRef, useState } from 'react';
import { Snippet, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { PlusIcon, TrashIcon } from './Icons';

export const SnippetsView: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { snippets, addSnippet, updateSnippet, removeSnippet } = useDictation();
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
              <SnippetRow
                key={snippet.id}
                snippet={snippet}
                triggerPlaceholder={t.triggerPlaceholder}
                expansionPlaceholder={t.expansionPlaceholder}
                deleteLabel={t.delete}
                onUpdate={updateSnippet}
                onDelete={removeSnippet}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const SnippetRow: React.FC<{
  snippet: Snippet;
  triggerPlaceholder: string;
  expansionPlaceholder: string;
  deleteLabel: string;
  onUpdate: (id: string, trigger: string, expansion: string) => void;
  onDelete: (id: string) => void;
}> = ({ snippet, triggerPlaceholder, expansionPlaceholder, deleteLabel, onUpdate, onDelete }) => {
  const [trigger, setTrigger] = useState(snippet.trigger);
  const [expansion, setExpansion] = useState(snippet.expansion);
  const skipCommit = useRef(false);

  useEffect(() => {
    setTrigger(snippet.trigger);
    setExpansion(snippet.expansion);
  }, [snippet.trigger, snippet.expansion]);

  const commit = () => {
    if (skipCommit.current) {
      skipCommit.current = false;
      return;
    }
    const nextTrigger = trigger.trim();
    const nextExpansion = expansion.trim();
    if (!nextTrigger || !nextExpansion) {
      setTrigger(snippet.trigger);
      setExpansion(snippet.expansion);
      return;
    }
    if (nextTrigger === snippet.trigger && nextExpansion === snippet.expansion) {
      setTrigger(snippet.trigger);
      setExpansion(snippet.expansion);
      return;
    }
    onUpdate(snippet.id, nextTrigger, nextExpansion);
  };

  const onBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const next = e.relatedTarget;
    if (next instanceof Node && e.currentTarget.contains(next)) return;
    commit();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    skipCommit.current = true;
    setTrigger(snippet.trigger);
    setExpansion(snippet.expansion);
    (e.target as HTMLElement).blur();
  };

  return (
    <div className="entry-row" onBlur={onBlur}>
      <div className="entry-edit">
        <input
          value={trigger}
          onChange={e => setTrigger(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={triggerPlaceholder}
          aria-label={triggerPlaceholder}
        />
        <textarea
          value={expansion}
          onChange={e => setExpansion(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={expansionPlaceholder}
          aria-label={expansionPlaceholder}
          rows={Math.min(6, Math.max(2, expansion.split('\n').length))}
        />
      </div>
      <button className="btn-icon" onClick={() => onDelete(snippet.id)} title={deleteLabel}>
        <TrashIcon size={14} />
      </button>
    </div>
  );
};
