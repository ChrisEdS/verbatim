import React, { useEffect, useRef, useState } from 'react';
import { ScratchNote, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { CopyIcon, PlusIcon, TrashIcon } from './Icons';

export const ScratchpadView: React.FC<{ uiLanguage: UiLanguage }> = ({ uiLanguage }) => {
  const t = translations[uiLanguage].dictation;
  const { scratchNotes, upsertScratchNote, addScratchNote, removeScratchNote, isRecording, liveText } = useDictation();
  const [activeId, setActiveId] = useState<string | null>(scratchNotes[0]?.id || null);
  const [draft, setDraft] = useState<ScratchNote | null>(scratchNotes[0] || null);
  const [copied, setCopied] = useState(false);
  const saveTimer = useRef<number | null>(null);

  const stored = scratchNotes.find(n => n.id === activeId) || null;
  const active = draft && draft.id === activeId ? draft : stored;

  useEffect(() => {
    if (!activeId && scratchNotes[0]) setActiveId(scratchNotes[0].id);
  }, [activeId, scratchNotes]);

  useEffect(() => {
    const next = scratchNotes.find(n => n.id === activeId) || null;
    setDraft(next);
  }, [activeId, scratchNotes]);

  const scheduleSave = (note: ScratchNote) => {
    setDraft(note);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      upsertScratchNote({ ...note, updatedAt: new Date().toISOString() });
    }, 400);
  };

  const createNote = () => {
    const note = addScratchNote();
    setActiveId(note.id);
  };

  const copyNote = async () => {
    if (!active) return;
    await navigator.clipboard.writeText([active.title, active.body].filter(Boolean).join('\n\n'));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.scratchTitle}</h1>
          <p>{t.scratchSubtitle}</p>
        </div>
        <button className="btn-primary" onClick={createNote}>
          <PlusIcon size={14} />
          {t.newNote}
        </button>
      </div>

      {scratchNotes.length === 0 ? (
        <div className="section-card dictation-empty">{t.emptyScratch}</div>
      ) : (
        <div className="scratch-layout">
          <div className="scratch-list">
            {scratchNotes.map(note => (
              <button
                key={note.id}
                className={`scratch-list-item ${note.id === activeId ? 'active' : ''}`}
                onClick={() => setActiveId(note.id)}
              >
                {note.title.trim() || t.untitledNote}
                <small>{new Date(note.updatedAt).toLocaleString(uiLanguage === 'de' ? 'de-DE' : 'en-US')}</small>
              </button>
            ))}
          </div>

          {active && (
            <div className="scratch-editor">
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <button className="btn-secondary" onClick={copyNote}>
                  <CopyIcon size={14} />
                  {copied ? t.copied : t.copy}
                </button>
                <button className="btn-icon" title={t.delete} onClick={() => {
                  removeScratchNote(active.id);
                  setActiveId(scratchNotes.find(n => n.id !== active.id)?.id || null);
                }}>
                  <TrashIcon size={14} />
                </button>
              </div>
              <input
                value={active.title}
                placeholder={t.untitledNote}
                onChange={e => scheduleSave({ ...active, title: e.target.value })}
              />
              <textarea
                value={active.body}
                placeholder={t.scratchPlaceholder}
                onChange={e => scheduleSave({ ...active, body: e.target.value })}
              />
              {isRecording && liveText && (
                <p className="entry-meta">{liveText}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
