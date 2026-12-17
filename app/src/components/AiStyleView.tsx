import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AiStyleLevel, AppSettings, DictationTone, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import {
  AiStyleDraft,
  AiStyleLayout,
  AiStyleResult,
  DEFAULT_AI_STYLE_LAYOUT,
  isDefaultAiStyleLayout,
  loadAiStyleDraft,
  loadAiStyleLayout,
  saveAiStyleDraft,
  saveAiStyleLayout
} from '../services/aiStyle';
import { GeminiError, shortGeminiError, stripAiStyle } from '../services/gemini';
import {
  AI_STYLE_IMPORT_ACCEPT,
  AiStyleFileError,
  buildExportBody,
  downloadTextFile,
  exportFileName,
  readImportedDocument,
  type AiStyleExportKind
} from '../services/aiStyleFiles';
import { CopyIcon, DownloadIcon, EraserIcon, ResetViewIcon, UndoIcon, UploadIcon } from './Icons';
import { AiStyleResultBar } from './AiStyleResultBar';

const TONE_IDS: DictationTone[] = ['formal', 'casual', 'very_casual', 'excited'];

interface AiStyleViewProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
}

export const AiStyleView: React.FC<AiStyleViewProps> = ({ uiLanguage, settings }) => {
  const t = translations[uiLanguage].aiStyle;
  const tones = translations[uiLanguage].dictation;
  const { style } = useDictation();
  const [draft, setDraft] = useState<AiStyleDraft>(() => loadAiStyleDraft(style.tone));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [layout, setLayout] = useState<AiStyleLayout>(() => loadAiStyleLayout());
  const saveTimer = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const levels: Array<{ id: AiStyleLevel; label: string; hint: string }> = [
    { id: 1, label: t.level1, hint: t.level1Hint },
    { id: 2, label: t.level2, hint: t.level2Hint },
    { id: 3, label: t.level3, hint: t.level3Hint }
  ];

  const toneLabels: Record<DictationTone, string> = useMemo(() => ({
    formal: tones.toneFormal,
    casual: tones.toneCasual,
    very_casual: tones.toneVeryCasual,
    excited: tones.toneExcited
  }), [tones]);

  const persist = (next: AiStyleDraft, immediate = false) => {
    setDraft(next);
    const write = () => {
      try {
        saveAiStyleDraft(next);
      } catch {
        /* quota: keep the in-memory draft */
      }
    };
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    if (immediate) {
      write();
      return;
    }
    saveTimer.current = window.setTimeout(write, 400);
  };

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, []);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const dragKind = useRef<'split' | 'height' | null>(null);

  const nextLayout = (current: AiStyleLayout, patch: Partial<AiStyleLayout>): AiStyleLayout => ({
    reportOpen: patch.reportOpen ?? current.reportOpen,
    split: Math.min(72, Math.max(28, patch.split ?? current.split)),
    height: Math.min(1200, Math.max(280, patch.height ?? current.height))
  });

  const persistLayout = (patch: Partial<AiStyleLayout>, save = true) => {
    const next = nextLayout(layoutRef.current, patch);
    layoutRef.current = next;
    setLayout(next);
    if (!save) return;
    try {
      saveAiStyleLayout(next);
    } catch {
      /* quota */
    }
  };

  const hasContent = Boolean(
    draft.source.trim()
    || draft.result?.text.trim()
    || draft.fileName
    || draft.previous
  );
  const canReset = hasContent || !isDefaultAiStyleLayout(layout);

  const resetView = () => {
    persist({
      ...draft,
      source: '',
      fileName: undefined,
      result: null,
      previous: null
    }, true);
    setError(null);
    setCopied(false);
    if (fileRef.current) fileRef.current.value = '';
    layoutRef.current = DEFAULT_AI_STYLE_LAYOUT;
    setLayout(DEFAULT_AI_STYLE_LAYOUT);
    try {
      saveAiStyleLayout(DEFAULT_AI_STYLE_LAYOUT);
    } catch {
      /* quota */
    }
  };

  const beginResize = (kind: 'split' | 'height', event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragKind.current = kind;
    setResizing(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* synthetic pointer ids are not capturable */
    }
    const onMove = (move: PointerEvent) => {
      const root = workspaceRef.current;
      if (!dragKind.current || !root) return;
      const rect = root.getBoundingClientRect();
      if (dragKind.current === 'split') {
        if (rect.width < 40) return;
        persistLayout({ split: ((move.clientX - rect.left) / rect.width) * 100 }, false);
        return;
      }
      persistLayout({ height: move.clientY - rect.top }, false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!dragKind.current) return;
      dragKind.current = null;
      setResizing(false);
      persistLayout({}, true);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizeMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const kind = dragKind.current;
    const root = workspaceRef.current;
    if (!kind || !root) return;
    const rect = root.getBoundingClientRect();
    if (kind === 'split') {
      if (rect.width < 40) return;
      persistLayout({ split: ((event.clientX - rect.left) / rect.width) * 100 }, false);
      return;
    }
    persistLayout({ height: event.clientY - rect.top }, false);
  };

  const endResize = () => {
    if (!dragKind.current) return;
    dragKind.current = null;
    setResizing(false);
    persistLayout({}, true);
  };

  const rewrite = async () => {
    if (!draft.source.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await stripAiStyle({
        settings,
        text: draft.source,
        level: draft.level,
        tone: draft.tone,
        audience: draft.audience
      });
      persist({
        ...draft,
        previous: draft.result,
        result
      }, true);
    } catch (err) {
      const message = err instanceof GeminiError
        ? shortGeminiError(err.message, uiLanguage)
        : (uiLanguage === 'en' ? 'Could not rewrite this text with Gemini.' : 'Der Text konnte mit Gemini nicht überarbeitet werden.');
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const copyResult = async () => {
    if (!draft.result?.text) return;
    await navigator.clipboard.writeText(draft.result.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const undo = () => {
    if (!draft.previous && !draft.result) return;
    persist({
      ...draft,
      result: draft.previous,
      previous: null
    }, true);
  };

  const updateResultText = (text: string) => {
    const result: AiStyleResult = {
      text,
      changes: draft.result?.changes || [],
      uncertainties: draft.result?.uncertainties || []
    };
    persist({ ...draft, result });
  };

  const importFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    try {
      const imported = await readImportedDocument(file, uiLanguage);
      persist({
        ...draft,
        source: imported.text,
        fileName: imported.fileName,
        result: null,
        previous: null
      }, true);
    } catch (err) {
      const message = err instanceof AiStyleFileError
        ? err.message
        : (uiLanguage === 'en' ? 'Could not open this file.' : 'Die Datei konnte nicht geöffnet werden.');
      setError(message);
    }
  };

  const exportResult = (kind: AiStyleExportKind) => {
    const text = draft.result?.text.trim();
    if (!text) return;
    const filename = exportFileName(draft.fileName, kind);
    const body = buildExportBody({
      text,
      kind,
      title: draft.fileName ? draft.fileName.replace(/\.[a-z0-9]+$/i, '') : t.title,
      changes: draft.result?.changes,
      uncertainties: draft.result?.uncertainties,
      changesLabel: t.changes,
      uncertaintiesLabel: t.uncertainties
    });
    downloadTextFile(filename, body, kind === 'md' ? 'text/markdown' : 'text/plain');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="page-header-actions">
          <button
            className="btn-secondary"
            type="button"
            onClick={resetView}
            disabled={!canReset}
            title={t.resetView}
          >
            <ResetViewIcon size={14} />
            {t.resetView}
          </button>
          <button
            className="btn-primary"
            type="button"
            onClick={() => void rewrite()}
            disabled={!draft.source.trim() || busy}
          >
            <EraserIcon size={14} />
            {busy ? t.rewriting : t.rewrite}
          </button>
        </div>
      </div>

      {error && (
        <p className="hub-mic-error" role="alert">{error}</p>
      )}

      <h3 className="section-title style-section-title">{t.levelTitle}</h3>
      <div className="style-cards">
        {levels.map(item => (
          <button
            key={item.id}
            type="button"
            className={`style-card ${draft.level === item.id ? 'active' : ''}`}
            aria-pressed={draft.level === item.id}
            onClick={() => persist({ ...draft, level: item.id })}
          >
            <strong>{item.label}</strong>
            <span>{item.hint}</span>
          </button>
        ))}
      </div>

      <div className="ai-style-meta">
        <div>
          <p className="scratch-meta">{t.toneTitle}</p>
          <div className="scratch-style-options">
            {TONE_IDS.map(tone => (
              <button
                key={tone}
                type="button"
                className={draft.tone === tone ? 'active' : ''}
                onClick={() => persist({ ...draft, tone })}
              >
                {toneLabels[tone]}
              </button>
            ))}
          </div>
        </div>
        <label className="ai-style-audience-field">
          <span className="scratch-meta">{t.audience}</span>
          <input
            type="text"
            value={draft.audience}
            onChange={e => persist({ ...draft, audience: e.target.value })}
            placeholder={t.audiencePlaceholder}
            aria-label={t.audience}
          />
        </label>
      </div>

      <div
        className={`ai-style-workspace${resizing ? ' is-resizing' : ''}`}
        ref={workspaceRef}
        style={{
          gridTemplateColumns: `${layout.split}% 12px minmax(0, 1fr)`,
          height: layout.height
        }}
      >
        <section
          className={`ai-style-pane ${dragging ? 'is-drop' : ''}`}
          onDragEnter={event => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragOver={event => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={event => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
          }}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            void importFile(event.dataTransfer.files[0]);
          }}
        >
          <div className="ai-style-pane-head">
            <label htmlFor="ai-style-source">{t.sourceLabel}</label>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              title={t.importHint}
            >
              <UploadIcon size={14} />
              {t.importFile}
            </button>
          </div>
          {draft.fileName && <p className="scratch-meta">{t.imported(draft.fileName)}</p>}
          <input
            ref={fileRef}
            type="file"
            accept={AI_STYLE_IMPORT_ACCEPT}
            hidden
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void importFile(file);
            }}
          />
          <textarea
            id="ai-style-source"
            value={draft.source}
            onChange={e => persist({ ...draft, source: e.target.value, fileName: draft.fileName })}
            placeholder={`${t.sourcePlaceholder} ${t.importHint}`}
            disabled={busy}
          />
          {dragging && <div className="ai-style-drop-hint">{t.importDrop}</div>}
        </section>
        <button
          type="button"
          className="ai-style-split"
          aria-label={t.resizeSplit}
          title={t.resizeSplit}
          onPointerDown={event => beginResize('split', event)}
          onPointerMove={onResizeMove}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        />
        <section className="ai-style-pane">
          <div className="ai-style-pane-head">
            <label htmlFor="ai-style-result">{t.resultLabel}</label>
          </div>
          <textarea
            id="ai-style-result"
            value={draft.result?.text || ''}
            onChange={e => updateResultText(e.target.value)}
            placeholder={t.resultPlaceholder}
            disabled={busy}
          />
          <AiStyleResultBar
            uiLanguage={uiLanguage}
            changes={draft.result?.changes || []}
            uncertainties={draft.result?.uncertainties || []}
            open={layout.reportOpen}
            onOpenChange={reportOpen => persistLayout({ reportOpen })}
          />
          <div className="ai-style-pane-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void copyResult()}
              disabled={!draft.result?.text}
            >
              <CopyIcon size={14} />
              {copied ? t.copied : t.copy}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportResult('txt')}
              disabled={!draft.result?.text}
            >
              <DownloadIcon size={14} />
              {t.exportTxt}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportResult('md')}
              disabled={!draft.result?.text}
            >
              <DownloadIcon size={14} />
              {t.exportMd}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={undo}
              disabled={!draft.previous}
            >
              <UndoIcon size={14} />
              {t.undo}
            </button>
          </div>
        </section>
        <button
          type="button"
          className="ai-style-resize-y"
          aria-label={t.resizeHeight}
          title={t.resizeHeight}
          onPointerDown={event => beginResize('height', event)}
          onPointerMove={onResizeMove}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        />
      </div>
    </div>
  );
};
