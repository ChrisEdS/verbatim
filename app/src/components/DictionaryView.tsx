import React, { useState } from 'react';
import { UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { PlusIcon, TrashIcon } from './Icons';

export const DictionaryView: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { dictionary, addDictionaryEntry, removeDictionaryEntry } = useDictation();
  const [word, setWord] = useState('');
  const [misspelling, setMisspelling] = useState('');
  const [correct, setCorrect] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    addDictionaryEntry(word, correct ? misspelling : undefined);
    setWord('');
    setMisspelling('');
    setCorrect(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.dictionaryTitle}</h1>
          <p>{t.dictionarySubtitle}</p>
        </div>
      </div>

      <form className="section-card stack-form" onSubmit={submit}>
        <input
          value={word}
          onChange={e => setWord(e.target.value)}
          placeholder={t.wordPlaceholder}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
          <input type="checkbox" checked={correct} onChange={e => setCorrect(e.target.checked)} />
          {t.misspellingLabel}
        </label>
        {correct && (
          <input
            value={misspelling}
            onChange={e => setMisspelling(e.target.value)}
            placeholder={t.misspellingPlaceholder}
          />
        )}
        <div>
          <button className="btn-primary" type="submit">
            <PlusIcon size={14} />
            {t.addWord}
          </button>
        </div>
      </form>

      <div className="section-card">
        {dictionary.length === 0 ? (
          <p className="dictation-empty" style={{ padding: 0 }}>{t.emptyDictionary}</p>
        ) : (
          <div className="entry-list">
            {dictionary.map(entry => (
              <div key={entry.id} className="entry-row">
                <div>
                  <strong>{entry.word}</strong>
                  {entry.misspelling && (
                    <div className="entry-meta">{entry.misspelling} → {entry.word}</div>
                  )}
                </div>
                <button className="btn-icon" onClick={() => removeDictionaryEntry(entry.id)} title={t.delete}>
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
