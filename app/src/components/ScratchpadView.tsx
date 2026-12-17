import React, { useEffect, useRef, useState } from 'react';
import { AiStyleLevel, AppSettings, DictationCleanup, DictationTone, ScratchNote, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { countWords } from '../services/dictation';
import { GeminiError, shortGeminiError, stripAiStyle } from '../services/gemini';
import { CopyIcon, EraserIcon, MicIcon, PlusIcon, SearchIcon, TrashIcon, TypeIcon, WandIcon } from './Icons';
import { AiStyleMenu } from './AiStyleMenu';
import { AiStyleResultBar } from './AiStyleResultBar';

export const ScratchpadView: React.FC<{ uiLanguage: UiLanguage; settings: AppSettings }> = ({ uiLanguage, settings }) => {
  const t = translations[uiLanguage].dictation;
  const {
    scratchNotes,
    upsertScratchNote,
    addScratchNote,
    removeScratchNote,
    isRecording,
    isPolishing,
    liveText,
    startRecording,
    stopRecording,
    micError,
    style,
    updateStyle,
    polishText
  } = useDictation();
  const [activeId, setActiveId] = useState<string | null>(scratchNotes[0]?.id || null);
  const [draft, setDraft] = useState<ScratchNote | null>(scratchNotes[0] || null);
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState('');
  const [styleOpen, setStyleOpen] = useState(false);
  const [stripOpen, setStripOpen] = useState(false);
  const [stripLevel, setStripLevel] = useState<AiStyleLevel>(2);
  const [stripAudience, setStripAudience] = useState('');
  const [stripBusy, setStripBusy] = useState(false);
  const [stripError, setStripError] = useState<string | null>(null);
  const [stripReport, setStripReport] = useState<{ changes: string[]; uncertainties: string[] } | null>(null);
  const [previousBody, setPreviousBody] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  const stored = scratchNotes.find(n => n.id === activeId) || null;
  const active = draft && draft.id === activeId ? draft : stored;
  const q = query.trim().toLowerCase();
  const visibleNotes = scratchNotes.filter(note => {
    if (!q) return true;
    return `${note.title}\n${note.body}`.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (!activeId && scratchNotes[0]) setActiveId(scratchNotes[0].id);
  }, [activeId, scratchNotes]);

  useEffect(() => {
    const next = scratchNotes.find(n => n.id === activeId) || null;
    setDraft(next);
  }, [activeId, scratchNotes]);

  useEffect(() => {
    setStripReport(null);
    setPreviousBody(null);
    setStripError(null);
  }, [activeId]);

  useEffect(() => {
    if (!styleOpen && !stripOpen) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (styleOpen && !styleRef.current?.contains(target)) setStyleOpen(false);
      if (stripOpen && !stripRef.current?.contains(target)) setStripOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [styleOpen, stripOpen]);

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
    setQuery('');
  };

  const copyNote = async () => {
    if (!active) return;
    await navigator.clipboard.writeText([active.title, active.body].filter(Boolean).join('\n\n'));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const dictate = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    bodyRef.current?.focus();
    void startRecording('insert');
  };

  const polish = async () => {
    if (!active?.body.trim() || isPolishing || isRecording || stripBusy) return;
    const next = await polishText(active.body);
    if (next && next !== active.body) scheduleSave({ ...active, body: next });
  };

  const strip = async () => {
    if (!active?.body.trim() || isPolishing || isRecording || stripBusy) return;
    setStripOpen(false);
    setStripBusy(true);
    setStripError(null);
    try {
      const result = await stripAiStyle({
        apiKey: settings.geminiApiKey || '',
        model: settings.geminiModel,
        text: active.body,
        level: stripLevel,
        tone: style.tone,
        audience: stripAudience
      });
      if (result.text && result.text !== active.body) {
        setPreviousBody(active.body);
        setStripReport({ changes: result.changes, uncertainties: result.uncertainties });
        scheduleSave({ ...active, body: result.text });
      }
    } catch (err) {
      const message = err instanceof GeminiError
        ? shortGeminiError(err.message, uiLanguage)
        : (uiLanguage === 'en' ? 'Could not rewrite this note with Gemini.' : 'Die Notiz konnte mit Gemini nicht überarbeitet werden.');
      setStripError(message);
    } finally {
      setStripBusy(false);
    }
  };

  const undoStrip = () => {
    if (!active || previousBody === null) return;
    scheduleSave({ ...active, body: previousBody });
    setPreviousBody(null);
    setStripReport(null);
  };

  const tones: Array<{ id: DictationTone; label: string }> = [
    { id: 'formal', label: t.toneFormal },
    { id: 'casual', label: t.toneCasual },
    { id: 'very_casual', label: t.toneVeryCasual },
    { id: 'excited', label: t.toneExcited }
  ];
  const cleanups: Array<{ id: DictationCleanup; label: string }> = [
    { id: 'none', label: t.cleanupNone },
    { id: 'light', label: t.cleanupLight },
    { id: 'medium', label: t.cleanupMedium }
  ];
  const toneLabel = tones.find(item => item.id === style.tone)?.label || t.toneFormal;
  const cleanupLabel = cleanups.find(item => item.id === style.cleanup)?.label || t.cleanupLight;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.scratchTitle}</h1>
          <p>{t.scratchSubtitle}</p>
        </div>
        <button className="btn-primary" type="button" onClick={createNote}>
          <PlusIcon size={14} />
          {t.newNote}
        </button>
      </div>

      {scratchNotes.length === 0 ? (
        <div className="section-card dictation-empty">{t.emptyScratch}</div>
      ) : (
        <div className="scratch-layout">
          <div className="scratch-list">
            <label className="scratch-search">
              <SearchIcon size={14} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t.scratchSearch}
                aria-label={t.scratchSearch}
              />
            </label>
            {visibleNotes.length === 0 ? (
              <p className="scratch-meta">{t.scratchSearchEmpty}</p>
            ) : (
              visibleNotes.map(note => (
                <button
                  key={note.id}
                  type="button"
                  className={`scratch-list-item ${note.id === activeId ? 'active' : ''}`}
                  onClick={() => setActiveId(note.id)}
                >
                  {note.title.trim() || t.untitledNote}
                  <small>{new Date(note.updatedAt).toLocaleString(uiLanguage === 'de' ? 'de-DE' : 'en-US')}</small>
                </button>
              ))
            )}
          </div>

          {active && (
            <div className="scratch-editor">
              {(micError || stripError) && (
                <p className="hub-mic-error" role="alert">{micError || stripError}</p>
              )}
              <input
                value={active.title}
                placeholder={t.untitledNote}
                onChange={e => scheduleSave({ ...active, title: e.target.value })}
                disabled={isPolishing || stripBusy}
              />
              <textarea
                ref={bodyRef}
                value={active.body}
                placeholder={t.scratchPlaceholder}
                onChange={e => scheduleSave({ ...active, body: e.target.value })}
                disabled={isPolishing || stripBusy}
              />
              {stripReport && (
                <AiStyleResultBar
                  uiLanguage={uiLanguage}
                  changes={stripReport.changes}
                  uncertainties={stripReport.uncertainties}
                  onUndo={undoStrip}
                  canUndo={previousBody !== null}
                />
              )}
              <div className="scratch-footer">
                <div className="scratch-footer-left">
                  <button
                    className={`btn-secondary scratch-dictate ${isRecording ? 'recording' : ''}`}
                    type="button"
                    onClick={dictate}
                    disabled={isPolishing || stripBusy}
                  >
                    <MicIcon size={14} />
                    {isRecording ? t.stop : t.scratchDictate}
                  </button>
                  <span className="scratch-hint" title={t.holdFn}>{t.holdFn}</span>
                </div>
                <div className="scratch-footer-right">
                  <span className="scratch-meta">
                    {stripBusy ? translations[uiLanguage].callDetail.stripAiBusy : isPolishing ? t.polishing : isRecording && liveText ? liveText : t.scratchWords(countWords(active.body))}
                  </span>
                  <div className="scratch-style-anchor" ref={styleRef}>
                    <button
                      className={`btn-secondary ${styleOpen ? 'active' : ''}`}
                      type="button"
                      onClick={() => {
                        setStripOpen(false);
                        setStyleOpen(open => !open);
                      }}
                      title={t.styleTitle}
                    >
                      <TypeIcon size={14} />
                      {toneLabel}
                    </button>
                    {styleOpen && (
                      <div className="scratch-style-pop">
                        <p className="scratch-meta">{t.styleTitle}</p>
                        <div className="scratch-style-options">
                          {tones.map(tone => (
                            <button
                              key={tone.id}
                              type="button"
                              className={style.tone === tone.id ? 'active' : ''}
                              onClick={() => updateStyle({ tone: tone.id })}
                            >
                              {tone.label}
                            </button>
                          ))}
                        </div>
                        <p className="scratch-meta">{t.cleanupTitle}</p>
                        <div className="scratch-style-options">
                          {cleanups.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              className={style.cleanup === item.id ? 'active' : ''}
                              onClick={() => updateStyle({ cleanup: item.id })}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    className="btn-secondary"
                    type="button"
                    onClick={() => void polish()}
                    disabled={!active.body.trim() || isPolishing || isRecording || stripBusy}
                    title={`${t.scratchPolish}: ${toneLabel}, ${cleanupLabel}`}
                  >
                    <WandIcon size={14} />
                    {t.scratchPolish}
                  </button>
                  <div className="scratch-style-anchor" ref={stripRef}>
                    <button
                      className={`btn-secondary ${stripOpen ? 'active' : ''}`}
                      type="button"
                      onClick={() => {
                        setStyleOpen(false);
                        setStripOpen(open => !open);
                      }}
                      disabled={!active.body.trim() || isPolishing || isRecording || stripBusy}
                      title={t.scratchStrip}
                    >
                      <EraserIcon size={14} />
                      {t.scratchStrip}
                    </button>
                    {stripOpen && (
                      <div className="scratch-style-pop">
                        <AiStyleMenu
                          uiLanguage={uiLanguage}
                          level={stripLevel}
                          onLevel={setStripLevel}
                          audience={stripAudience}
                          onAudience={setStripAudience}
                          busy={stripBusy}
                          disabled={!active.body.trim()}
                          onRun={() => void strip()}
                        />
                      </div>
                    )}
                  </div>
                  <button className="btn-secondary" type="button" onClick={() => void copyNote()}>
                    <CopyIcon size={14} />
                    {copied ? t.copied : t.copy}
                  </button>
                  <button
                    className="btn-icon"
                    type="button"
                    title={t.delete}
                    onClick={() => {
                      removeScratchNote(active.id);
                      setActiveId(scratchNotes.find(n => n.id !== active.id)?.id || null);
                    }}
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
