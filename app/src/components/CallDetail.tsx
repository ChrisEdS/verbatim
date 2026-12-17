import React, { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { useModalA11y } from '../hooks/useModalA11y';
import { AiStyleLevel, AppSettings, CallRecord, ActionItem, SummaryData, SummaryFocus } from '../types';
import { UiLanguage, translations } from '../data/translations';
import { analyzeCallWithGemini, GeminiError, shortGeminiError, stripAiStyle, stripAiStyleFromSummary, translateCallWithGemini } from '../services/gemini';
import { useDictation } from '../context/DictationContext';
import { AiStyleMenu } from './AiStyleMenu';
import { AiStyleResultBar } from './AiStyleResultBar';
import { buildSharedNote, MAILTO_SAFE_LENGTH, mailtoUrl } from '../services/share';
import { downloadIcs } from '../services/ics';
import { loadAudioBlob } from '../services/dictationAudio';
import { createTrelloBoardForCall, hasTrelloCredentials, TrelloError } from '../services/trello';
import { unspecifiedDueDate } from '../services/dates';
import { firstParticipantName, formatParticipantList, participantLabels } from '../services/participants';
import { readingMinutes, transcriptAsText } from '../services/textSearch';
import { applyTodoPatch, mergeRegenActionItems } from '../services/todos';
import { DueDatePicker } from './DueDatePicker';
import { TodoCardModal } from './TodoCardModal';
import { HighlightedText, InNoteSearchBar } from './InNoteSearch';
import { useInNoteSearch } from '../hooks/useInNoteSearch';
import {
  ArrowLeftIcon,
  PlayIcon,
  PauseIcon,
  DownloadIcon,
  CopyIcon,
  ShareIcon,
  PlusIcon,
  CheckSquareIcon,
  ClockIcon,
  CalendarIcon,
  UsersIcon,
  SparklesIcon,
  TrashIcon,
  FileTextIcon,
  RefreshIcon,
  ExpandIcon,
  EraserIcon
} from './Icons';

type DetailTab = 'thoughts' | 'transcript' | 'summary' | 'todos';
type SummarySection = 'executive' | 'keyTopics' | 'decisions' | 'openQuestions' | 'nextSteps';

interface CallDetailProps {
  call: CallRecord;
  onBack: () => void;
  onUpdateCall: (updatedCall: CallRecord) => void;
  uiLanguage?: UiLanguage;
  settings?: AppSettings;
  onOpenSettings?: () => void;
}

export const CallDetail: React.FC<CallDetailProps> = ({
  call,
  onBack,
  onUpdateCall,
  uiLanguage = 'de',
  settings,
  onOpenSettings
}) => {
  const t = translations[uiLanguage].callDetail;
  const { style } = useDictation();
  const [activeTab, setActiveTab] = useState<DetailTab>('summary');
  const [editingSection, setEditingSection] = useState<SummarySection | null>(null);
  const [isUpdatingSummary, setIsUpdatingSummary] = useState(false);
  const [focusMenuOpen, setFocusMenuOpen] = useState(false);
  const [focusHint, setFocusHint] = useState('');
  const focusMenuRef = useRef<HTMLDivElement>(null);
  const [stripMenuOpen, setStripMenuOpen] = useState(false);
  const [stripLevel, setStripLevel] = useState<AiStyleLevel>(2);
  const [stripAudience, setStripAudience] = useState('');
  const [stripBusy, setStripBusy] = useState(false);
  const [stripReport, setStripReport] = useState<{ changes: string[]; uncertainties: string[] } | null>(null);
  const [previousSummary, setPreviousSummary] = useState<SummaryData | null>(null);
  const stripMenuRef = useRef<HTMLDivElement>(null);
  const [sfStripMenuOpen, setSfStripMenuOpen] = useState(false);
  const [previousSalesforce, setPreviousSalesforce] = useState<string | null>(null);
  const [sfStripReport, setSfStripReport] = useState<{ changes: string[]; uncertainties: string[] } | null>(null);
  const sfStripMenuRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeLanguage, setActiveLanguage] = useState<'de' | 'en'>(call.language);
  const [filterAssignee, setFilterAssignee] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [trelloBusy, setTrelloBusy] = useState(false);
  const [salesforceOpen, setSalesforceOpen] = useState(false);
  const [salesforceDraft, setSalesforceDraft] = useState('');
  const emailDialogRef = useRef<HTMLDivElement>(null);
  const salesforceDialogRef = useRef<HTMLDivElement>(null);
  const closeEmail = useCallback(() => setEmailOpen(false), []);
  const closeSalesforce = useCallback(() => setSalesforceOpen(false), []);
  useModalA11y(emailOpen, closeEmail, emailDialogRef);
  useModalA11y(salesforceOpen, closeSalesforce, salesforceDialogRef);

  // New todo inputs
  const [isAddingTodo, setIsAddingTodo] = useState(false);
  const [newTask, setNewTask] = useState('');
  const [newAssignee, setNewAssignee] = useState(firstParticipantName(call.participants, 'Nicht festgelegt'));
  const [newDueDate, setNewDueDate] = useState('');
  const [newPriority, setNewPriority] = useState<'Hoch' | 'Mittel' | 'Niedrig'>('Mittel');
  const [openTodoId, setOpenTodoId] = useState<string | null>(null);

  // Audio playback ticker / real audio element
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [resolvedAudioUrl, setResolvedAudioUrl] = useState<string | null>(null);
  const hasPlayableAudio = Boolean(
    (call.audioUrl && !call.audioUrl.startsWith('blob:')) || call.audioKey
  );

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    const load = async () => {
      if (call.audioUrl && !call.audioUrl.startsWith('blob:')) {
        setResolvedAudioUrl(call.audioUrl);
        return;
      }
      if (call.audioKey) {
        const blob = await loadAudioBlob(call.audioKey);
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setResolvedAudioUrl(objectUrl);
        return;
      }
      setResolvedAudioUrl(null);
    };
    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [call.audioKey, call.audioUrl]);

  useEffect(() => {
    if (resolvedAudioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(() => setIsPlaying(false));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, resolvedAudioUrl]);

  // Toggle todo completion
  const handleToggleTodo = (todoId: string) => {
    const updatedActionItems = call.actionItems.map(item =>
      item.id === todoId
        ? applyTodoPatch(item, { completed: !item.completed, status: item.completed ? 'open' : 'done' })
        : item
    );
    onUpdateCall({ ...call, actionItems: updatedActionItems });
  };

  // Add new todo
  const handleAddTodo = () => {
    if (!newTask.trim()) return;
    const newTodo: ActionItem = {
      id: 'todo-' + Date.now(),
      task: newTask,
      assignee: newAssignee || 'Nicht festgelegt',
      dueDate: newDueDate || unspecifiedDueDate(uiLanguage),
      priority: newPriority,
      completed: false,
      status: 'open',
      description: '',
      checklist: []
    };
    onUpdateCall({ ...call, actionItems: [...call.actionItems, newTodo] });
    setNewTask('');
    setIsAddingTodo(false);
  };

  const handleUpdateTodo = (todoId: string, patch: Partial<ActionItem>) => {
    onUpdateCall({
      ...call,
      actionItems: call.actionItems.map(item =>
        item.id === todoId ? applyTodoPatch(item, patch) : item
      )
    });
  };

  const handleDeleteTodo = (todoId: string) => {
    onUpdateCall({
      ...call,
      actionItems: call.actionItems.filter(item => item.id !== todoId)
    });
  };

  const handleEditSummary = (newText: string) => {
    onUpdateCall({
      ...call,
      summary: {
        ...call.summary,
        executiveSummary: newText
      }
    });
  };

  const handleEditSummaryList = (field: keyof Pick<SummaryData, 'keyTopics' | 'decisions' | 'openQuestions' | 'nextSteps'>, raw: string) => {
    onUpdateCall({
      ...call,
      summary: {
        ...call.summary,
        [field]: raw.split('\n').map(line => line.replace(/^[-•]\s*/, '').trim()).filter(Boolean)
      }
    });
  };

  useEffect(() => {
    if (!focusMenuOpen && !stripMenuOpen && !sfStripMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (focusMenuOpen && !focusMenuRef.current?.contains(target)) {
        setFocusMenuOpen(false);
      }
      if (stripMenuOpen && !stripMenuRef.current?.contains(target)) {
        setStripMenuOpen(false);
      }
      if (sfStripMenuOpen && !sfStripMenuRef.current?.contains(target)) {
        setSfStripMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFocusMenuOpen(false);
        setStripMenuOpen(false);
        setSfStripMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [focusMenuOpen, stripMenuOpen, sfStripMenuOpen]);

  const openSummaryFocusMenu = () => {
    if (isUpdatingSummary) return;
    if (!transcriptAsText(call.transcript)) {
      showNotification(t.updateSummaryEmpty);
      return;
    }
    setFocusMenuOpen(open => !open);
  };

  const handleUpdateSummary = async (focus: SummaryFocus) => {
    const transcriptText = transcriptAsText(call.transcript);
    if (!transcriptText) {
      showNotification(t.updateSummaryEmpty);
      return;
    }

    setFocusMenuOpen(false);
    setIsUpdatingSummary(true);
    try {
      const result = await analyzeCallWithGemini({
        apiKey: settings?.geminiApiKey || '',
        model: settings?.geminiModel,
        language: activeLanguage,
        title: call.title,
        participants: participantLabels(call.participants),
        callDate: call.date,
        transcriptText,
        privateNotes: call.notes,
        skipTranscript: true,
        focus,
        focusHint
      });
      onUpdateCall({
        ...call,
        summary: result.summary,
        actionItems: mergeRegenActionItems(call.actionItems, result.actionItems),
        summaryFocus: focus
      });
      showNotification(t.updateSummaryDone);
    } catch (err) {
      const message = err instanceof GeminiError
        ? err.message
        : (uiLanguage === 'en' ? 'Could not update the summary.' : 'Die Summary konnte nicht aktualisiert werden.');
      showNotification(message);
    } finally {
      setIsUpdatingSummary(false);
    }
  };

  const hasSummaryText = Boolean(
    call.summary.executiveSummary.trim() ||
    call.summary.keyTopics.length ||
    call.summary.decisions.length ||
    call.summary.openQuestions.length ||
    call.summary.nextSteps.length
  );

  const handleStripSummary = async () => {
    if (!hasSummaryText) {
      showNotification(t.stripAiEmpty);
      return;
    }
    setStripMenuOpen(false);
    setStripBusy(true);
    try {
      const result = await stripAiStyleFromSummary({
        apiKey: settings?.geminiApiKey || '',
        model: settings?.geminiModel,
        summary: call.summary,
        level: stripLevel,
        tone: style.tone,
        audience: stripAudience
      });
      setPreviousSummary(call.summary);
      setStripReport({ changes: result.changes, uncertainties: result.uncertainties });
      onUpdateCall({
        ...call,
        summary: result.summary
      });
      showNotification(t.stripAiDone);
    } catch (err) {
      const message = err instanceof GeminiError
        ? shortGeminiError(err.message, uiLanguage)
        : (uiLanguage === 'en' ? 'Could not rewrite this summary with Gemini.' : 'Die Summary konnte mit Gemini nicht überarbeitet werden.');
      showNotification(message);
    } finally {
      setStripBusy(false);
    }
  };

  const handleUndoStripSummary = () => {
    if (!previousSummary) return;
    onUpdateCall({ ...call, summary: previousSummary });
    setPreviousSummary(null);
    setStripReport(null);
  };

  const handleStripSalesforce = async () => {
    if (!salesforceDraft.trim()) {
      showNotification(t.stripAiEmpty);
      return;
    }
    setSfStripMenuOpen(false);
    setStripBusy(true);
    try {
      const result = await stripAiStyle({
        apiKey: settings?.geminiApiKey || '',
        model: settings?.geminiModel,
        text: salesforceDraft,
        level: stripLevel,
        tone: style.tone,
        audience: stripAudience
      });
      setPreviousSalesforce(salesforceDraft);
      setSfStripReport({ changes: result.changes, uncertainties: result.uncertainties });
      setSalesforceDraft(result.text);
      showNotification(t.stripAiDone);
    } catch (err) {
      const message = err instanceof GeminiError
        ? shortGeminiError(err.message, uiLanguage)
        : (uiLanguage === 'en' ? 'Could not rewrite this note with Gemini.' : 'Die Notiz konnte mit Gemini nicht überarbeitet werden.');
      showNotification(message);
    } finally {
      setStripBusy(false);
    }
  };

  const handleUndoStripSalesforce = () => {
    if (previousSalesforce === null) return;
    setSalesforceDraft(previousSalesforce);
    setPreviousSalesforce(null);
    setSfStripReport(null);
  };

  const sharedNote = buildSharedNote(call, uiLanguage);

  const handleExportMarkdown = () => {
    const blob = new Blob([sharedNote.markdown], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${call.title.replace(/\s+/g, '_')}_Notes.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification(uiLanguage === 'en' ? 'Markdown downloaded.' : 'Markdown-Datei heruntergeladen!');
  };

  const handleCopyNote = async () => {
    await navigator.clipboard?.writeText(sharedNote.body);
    showNotification(t.copySuccess);
  };

  const handleOpenEmailDraft = () => {
    setEmailTo('');
    setEmailSubject(sharedNote.subject);
    setEmailBody(sharedNote.body);
    setEmailOpen(true);
  };

  const handleSendMailto = async () => {
    const url = mailtoUrl(emailTo, emailSubject, emailBody);
    if (url.length > MAILTO_SAFE_LENGTH) {
      await navigator.clipboard?.writeText(emailBody);
      window.location.href = mailtoUrl(emailTo, emailSubject, '');
      showNotification(t.emailCopiedLong);
    } else {
      window.location.href = url;
    }
    setEmailOpen(false);
  };

  const handleTrello = async () => {
    if (call.trelloBoardUrl) {
      window.open(call.trelloBoardUrl, '_blank', 'noopener');
      return;
    }
    if (!hasTrelloCredentials(settings?.trelloApiKey, settings?.trelloToken)) {
      showNotification(
        uiLanguage === 'en'
          ? 'Add Trello key and token in Settings first.'
          : 'Bitte zuerst Trello-Schlüssel und Token unter Einstellungen eintragen.'
      );
      onOpenSettings?.();
      return;
    }
    setTrelloBusy(true);
    try {
      const url = await createTrelloBoardForCall(
        call,
        settings?.trelloApiKey || '',
        settings?.trelloToken || '',
        uiLanguage
      );
      onUpdateCall({ ...call, trelloBoardUrl: url });
      window.open(url, '_blank', 'noopener');
      showNotification(uiLanguage === 'en' ? 'Trello board created.' : 'Trello-Board erstellt.');
    } catch (err) {
      const message = err instanceof TrelloError
        ? err.message
        : (uiLanguage === 'en' ? 'Trello request failed.' : 'Trello-Anfrage fehlgeschlagen.');
      showNotification(message);
    } finally {
      setTrelloBusy(false);
    }
  };

  const handlePrintPDF = () => {
    setActiveTab('summary');
    window.setTimeout(() => window.print(), 50);
  };

  const handleLanguageChange = async (nextLanguage: 'de' | 'en') => {
    if (nextLanguage === activeLanguage) return;
    setIsTranslating(true);
    try {
      const translated = await translateCallWithGemini({
        apiKey: settings?.geminiApiKey || '',
        model: settings?.geminiModel,
        targetLanguage: nextLanguage,
        summary: call.summary,
        actionItems: call.actionItems
      });
      onUpdateCall({
        ...call,
        language: nextLanguage,
        summary: translated.summary,
        actionItems: translated.actionItems
      });
      setActiveLanguage(nextLanguage);
    } catch (err) {
      const message = err instanceof GeminiError
        ? err.message
        : (uiLanguage === 'en'
          ? 'Could not translate this summary with Gemini.'
          : 'Die Zusammenfassung konnte mit Gemini nicht übersetzt werden.');
      showNotification(message);
    } finally {
      setIsTranslating(false);
    }
  };

  const getSalesforceSummaryText = () => {
    if (call.summary.technicalSummary) {
      return call.summary.technicalSummary;
    }
    const _topicsStr = call.summary.keyTopics.length > 0 ? call.summary.keyTopics.map(topic => `• ${topic}`).join('\n') : '• Keine spezifischen Themen';
    void _topicsStr;
    const decisionsStr = call.summary.decisions.length > 0 ? call.summary.decisions.map(d => `• ${d}`).join('\n') : '• Keine Beschlüsse im Call';
    const questionsStr = call.summary.openQuestions.length > 0
      ? call.summary.openQuestions.map(q => `• ${q}`).join('\n')
      : '• Keine offenen Blocker';
    const todosStr = call.actionItems.length > 0
      ? call.actionItems.slice(0, 3).map(a => `• [${a.priority}] ${a.task} (${a.assignee})`).join('\n')
      : '• Keine Action Items definiert';

    return `[SALESFORCE TECH SUMMARY]
Call: ${call.title} | ${call.date}
Teilnehmer: ${formatParticipantList(call.participants)}

KERNAUSSAGEN:
${call.summary.executiveSummary}

BESCHLÜSSE / ERKENNTNISSE:
${decisionsStr}

OFFENE PUNKTE / BLOCKER:
${questionsStr}

NEXT STEPS:
${todosStr}`;
  };

  const openSalesforceNote = () => {
    setSalesforceDraft(getSalesforceSummaryText());
    setSalesforceOpen(true);
  };

  const saveSalesforceNote = () => {
    onUpdateCall({
      ...call,
      summary: {
        ...call.summary,
        technicalSummary: salesforceDraft
      }
    });
  };

  const handleSaveSalesforce = () => {
    saveSalesforceNote();
    showNotification(t.salesforceSaved);
  };

  const handleCopySalesforce = async () => {
    saveSalesforceNote();
    await navigator.clipboard?.writeText(salesforceDraft);
    showNotification(t.salesforceCopied);
  };

  const showNotification = (msg: string) => {
    setCopyFeedback(msg);
    setTimeout(() => setCopyFeedback(null), 3000);
  };

  const formatSec = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const filteredTodos = call.actionItems.filter(item => {
    const matchesAssignee = filterAssignee === 'all' || item.assignee === filterAssignee;
    const matchesPriority = filterPriority === 'all' || item.priority === filterPriority;
    return matchesAssignee && matchesPriority;
  });

  const transcriptSources = useMemo(() => call.transcript.map(seg => seg.text), [call.transcript]);
  const summarySources = useMemo(() => [
    call.summary.executiveSummary,
    ...call.summary.keyTopics,
    ...call.summary.decisions,
    ...call.summary.openQuestions,
    ...call.summary.nextSteps
  ], [call.summary]);

  const transcriptSearch = useInNoteSearch({
    enabled: activeTab === 'transcript',
    sources: transcriptSources
  });
  const summarySearch = useInNoteSearch({
    enabled: activeTab === 'summary',
    sources: summarySources
  });

  const topicOffset = 1;
  const decisionOffset = topicOffset + call.summary.keyTopics.length;
  const questionOffset = decisionOffset + call.summary.decisions.length;
  const nextStepOffset = questionOffset + call.summary.openQuestions.length;
  const readMinutes = readingMinutes(call.summary.executiveSummary);

  const handleCopyTranscript = async () => {
    const text = transcriptAsText(call.transcript);
    if (!text) return;
    await navigator.clipboard?.writeText(text);
    showNotification(t.copySuccess);
  };

  const handleCopySummary = async () => {
    await navigator.clipboard?.writeText(sharedNote.body);
    showNotification(t.copySuccess);
  };

  return (
    <div>
      {salesforceOpen && (
        <div className="modal-overlay" onClick={closeSalesforce}>
          <div
            className="modal-content"
            ref={salesforceDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sf-note-title"
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: 640 }}
          >
            <div className="modal-header">
              <h2 className="modal-title" id="sf-note-title">{t.salesforceTitle}</h2>
              <button className="btn-icon" onClick={closeSalesforce}>✕</button>
            </div>
            <p className="sf-note-hint">{t.salesforceBodyHint}</p>
            <textarea
              rows={14}
              style={{ width: '100%', marginTop: '0.85rem', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
              value={salesforceDraft}
              onChange={e => setSalesforceDraft(e.target.value)}
              aria-label={t.salesforceTitle}
              disabled={stripBusy}
            />
            {sfStripReport && (
              <AiStyleResultBar
                uiLanguage={uiLanguage}
                changes={sfStripReport.changes}
                uncertainties={sfStripReport.uncertainties}
                onUndo={handleUndoStripSalesforce}
                canUndo={previousSalesforce !== null}
              />
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.85rem', flexWrap: 'wrap' }}>
              <div className="summary-focus-wrap" ref={sfStripMenuRef}>
                <button
                  type="button"
                  className={`btn-secondary ${sfStripMenuOpen ? 'is-open' : ''}`}
                  onClick={() => setSfStripMenuOpen(open => !open)}
                  disabled={stripBusy || !salesforceDraft.trim()}
                  title={stripBusy ? t.stripAiBusy : t.stripAi}
                  aria-expanded={sfStripMenuOpen}
                  aria-haspopup="menu"
                >
                  <EraserIcon size={14} />
                  {t.stripAi}
                </button>
                {sfStripMenuOpen && (
                  <div className="summary-focus-menu opens-up">
                    <AiStyleMenu
                      uiLanguage={uiLanguage}
                      level={stripLevel}
                      onLevel={setStripLevel}
                      audience={stripAudience}
                      onAudience={setStripAudience}
                      busy={stripBusy}
                      disabled={!salesforceDraft.trim()}
                      onRun={() => void handleStripSalesforce()}
                    />
                  </div>
                )}
              </div>
              <button className="btn-secondary" onClick={closeSalesforce}>{t.cancel}</button>
              <button className="btn-secondary" onClick={handleSaveSalesforce}>{t.salesforceSave}</button>
              <button className="btn-primary" onClick={() => void handleCopySalesforce()}>
                {t.salesforceCopy}
              </button>
            </div>
          </div>
        </div>
      )}

      {emailOpen && (
        <div className="modal-overlay" onClick={closeEmail}>
          <div
            className="modal-content"
            ref={emailDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="email-note-title"
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: 560 }}
          >
            <div className="modal-header">
              <h2 className="modal-title" id="email-note-title">{t.emailText}</h2>
              <button className="btn-icon" onClick={closeEmail}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>{t.emailTo}</label>
                <input
                  type="email"
                  style={{ width: '100%' }}
                  placeholder="team@example.com"
                  value={emailTo}
                  onChange={e => setEmailTo(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>{t.emailSubject}</label>
                <input
                  type="text"
                  style={{ width: '100%' }}
                  value={emailSubject}
                  onChange={e => setEmailSubject(e.target.value)}
                />
              </div>
              <textarea
                rows={10}
                style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
                value={emailBody}
                onChange={e => setEmailBody(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button className="btn-secondary" onClick={closeEmail}>{t.cancel}</button>
                <button className="btn-primary" onClick={handleSendMailto}>{t.emailOpen}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {copyFeedback && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          backgroundColor: 'var(--success-light)',
          color: 'var(--success)',
          padding: '0.75rem 1.25rem',
          borderRadius: 'var(--radius-sm)',
          zIndex: 9999,
          boxShadow: 'var(--shadow-md)',
          fontWeight: 600
        }}>
          {copyFeedback}
        </div>
      )}

      {/* Top Header */}
      <div className="detail-header">
        <button className="back-btn" onClick={onBack}>
          <ArrowLeftIcon size={16} />
          <span>{t.backToDashboard}</span>
        </button>

        <div className="detail-title-row">
          <div>
            <h1 className="detail-title">{call.title}</h1>
            <div className="detail-meta-bar">
              <span className="detail-meta-item">
                <CalendarIcon size={14} />
                {call.date}
              </span>
              <span className="detail-meta-item">
                <ClockIcon size={14} />
                {call.audioDurationFormatted || formatSec(call.duration)}
              </span>
              <span className="detail-meta-item">
                <UsersIcon size={14} />
                {formatParticipantList(call.participants)}
              </span>
            </div>
          </div>

          <div className="detail-actions">
            <div className="action-group">
              <span className="action-group-label">{t.actionGroupLanguage}</span>
              <div className="action-group-buttons">
                <select
                  value={activeLanguage}
                  onChange={e => handleLanguageChange(e.target.value as 'de' | 'en')}
                  disabled={isTranslating}
                  title={t.summaryLangLabel}
                  aria-label={t.actionGroupLanguage}
                >
                  <option value="de">Deutsch (DE)</option>
                  <option value="en">English (EN)</option>
                </select>
                {isTranslating && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {uiLanguage === 'en' ? 'Translating…' : 'Übersetze…'}
                  </span>
                )}
              </div>
            </div>

            <div className="action-group">
              <span className="action-group-label">{t.actionGroupShare}</span>
              <div className="action-group-buttons">
                <button className="btn-secondary" onClick={handleCopyNote} title={t.copyNoteHint}>
                  <CopyIcon size={16} />
                  <span>{t.copyNote}</span>
                </button>
                <button className="btn-secondary" onClick={handleOpenEmailDraft} title={t.emailHint}>
                  <ShareIcon size={16} />
                  <span>{t.emailText}</span>
                </button>
              </div>
            </div>

            <div className="action-group">
              <span className="action-group-label">{t.actionGroupExport}</span>
              <div className="action-group-buttons">
                <button className="btn-secondary" onClick={handleExportMarkdown} title={t.markdownHint}>
                  <DownloadIcon size={16} />
                  <span>{t.markdown}</span>
                </button>
                <button className="btn-secondary" onClick={handlePrintPDF} title={t.pdfHint}>
                  <span>{t.pdf}</span>
                </button>
                <button className="btn-secondary" onClick={() => downloadIcs(call)} title={t.exportCalendar}>
                  <CalendarIcon size={16} />
                  <span>.ics</span>
                </button>
              </div>
            </div>

            <div className="action-group">
              <span className="action-group-label">{t.actionGroupCrm}</span>
              <div className="action-group-buttons">
                <button
                  className="btn-secondary"
                  onClick={handleTrello}
                  disabled={trelloBusy}
                  title={t.trelloHint}
                >
                  <span>{call.trelloBoardUrl ? (uiLanguage === 'en' ? 'Open Trello' : 'Trello öffnen') : t.trelloBoard}</span>
                </button>
                <button className="btn-secondary" onClick={openSalesforceNote} title={t.salesforceHint}>
                  {t.salesforcePost}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {hasPlayableAudio && (
      <div className="audio-player-card">
        {resolvedAudioUrl && (
          <audio
            ref={audioRef}
            src={resolvedAudioUrl}
            onTimeUpdate={() => {
              if (audioRef.current) {
                setCurrentTime(Math.floor(audioRef.current.currentTime));
              }
            }}
            onEnded={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
          />
        )}
        <button
          type="button"
          className="player-play-btn"
          disabled={!resolvedAudioUrl}
          onClick={() => setIsPlaying(!isPlaying)}
          title={isPlaying ? 'Pause' : 'Abspielen'}
          aria-label={isPlaying ? 'Pause' : 'Abspielen'}
        >
          {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
        </button>

        <div className="waveform-scrubber">
          <div
            className="waveform-bars"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickPos = (e.clientX - rect.left) / rect.width;
              const newSec = Math.floor(clickPos * call.duration);
              setCurrentTime(newSec);
              if (audioRef.current) {
                audioRef.current.currentTime = newSec;
              }
            }}
          >
            {Array.from({ length: 48 }).map((_, idx) => {
              const progressRatio = idx / 48;
              const currentRatio = currentTime / (call.duration || 1);
              const isActive = progressRatio <= currentRatio;
              // deterministic stylized wave heights
              const heightPct = 25 + Math.sin(idx * 0.45) * 40 + Math.cos(idx * 0.9) * 20;

              return (
                <div
                  key={idx}
                  className={`bar ${isActive ? 'active' : ''}`}
                  style={{ height: `${Math.max(15, Math.min(100, heightPct))}%` }}
                />
              );
            })}
          </div>

          <div className="player-time">
            <span>{formatSec(currentTime)}</span>
            <span style={{ color: 'var(--text-secondary)' }}>Synchronisierte Transkript-Wiedergabe</span>
            <span>{formatSec(call.duration)}</span>
          </div>
        </div>
      </div>
      )}

      <div className="tabs-container">
        <button
          className={`tab-btn ${activeTab === 'thoughts' ? 'active' : ''}`}
          onClick={() => setActiveTab('thoughts')}
        >
          <FileTextIcon size={16} />
          <span>{t.tabThoughts}</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'transcript' ? 'active' : ''}`}
          onClick={() => setActiveTab('transcript')}
        >
          <ClockIcon size={16} />
          <span>{t.tabTranscript}</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`}
          onClick={() => setActiveTab('summary')}
        >
          <SparklesIcon size={16} />
          <span>{t.tabSummary}</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'todos' ? 'active' : ''}`}
          onClick={() => setActiveTab('todos')}
        >
          <CheckSquareIcon size={16} />
          <span>{t.tabTodos} ({call.actionItems.length})</span>
        </button>
      </div>

      {activeTab === 'thoughts' && (
        <div className="section-card thoughts-card">
          <textarea
            className="thoughts-editor"
            placeholder={t.notesPlaceholder}
            value={call.notes || ''}
            onChange={e => onUpdateCall({ ...call, notes: e.target.value })}
          />
          <p className="thoughts-hint">{t.thoughtsHint}</p>
        </div>
      )}

      {activeTab === 'transcript' && (
        <div className="section-card">
          <div className="section-heading-row">
            <h3 className="section-title" style={{ margin: 0 }}>{t.tabTranscript}</h3>
            <div className="section-heading-actions">
              <span className="section-heading-hint">{t.transcriptHint}</span>
              <InNoteSearchBar search={transcriptSearch} placeholder={t.searchTranscript} />
              <button type="button" className="btn-icon" onClick={handleCopyTranscript} title={t.copyTranscript}>
                <CopyIcon size={16} />
              </button>
            </div>
          </div>
          <div className="transcript-list">
            {call.transcript.map((seg, index) => {
              const isActive = currentTime >= seg.startTime && currentTime <= seg.endTime;
              return (
                <div
                  key={seg.id}
                  className={`transcript-segment ${isActive ? 'karaoke-active' : ''}`}
                  onClick={() => {
                    setCurrentTime(seg.startTime);
                    setIsPlaying(true);
                  }}
                >
                  <div className="segment-header">
                    <span className="segment-speaker">{seg.speaker}</span>
                    <span className="segment-time">
                      {formatSec(seg.startTime)} - {formatSec(seg.endTime)}
                    </span>
                  </div>
                  <p className="segment-text">
                    <HighlightedText
                      text={seg.text}
                      sourceIndex={index}
                      matches={transcriptSearch.matches}
                      activeIndex={transcriptSearch.activeIndex}
                    />
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'summary' && (
        <div className="print-summary summary-document">
          <div className="summary-toolbar">
            <span className="summary-read-time">{t.minRead(readMinutes)}</span>
            <div className="summary-toolbar-actions">
              <InNoteSearchBar search={summarySearch} placeholder={t.searchSummary} />
              <button type="button" className="btn-icon" onClick={handleCopySummary} title={t.copySummary}>
                <CopyIcon size={16} />
              </button>
              <div className="summary-focus-wrap" ref={stripMenuRef}>
                <button
                  type="button"
                  className={`btn-icon ${stripMenuOpen ? 'is-open' : ''}`}
                  onClick={() => {
                    if (stripBusy || isUpdatingSummary) return;
                    if (!hasSummaryText) {
                      showNotification(t.stripAiEmpty);
                      return;
                    }
                    setFocusMenuOpen(false);
                    setStripMenuOpen(open => !open);
                  }}
                  disabled={stripBusy || isUpdatingSummary}
                  title={stripBusy ? t.stripAiBusy : t.stripAi}
                  aria-expanded={stripMenuOpen}
                  aria-haspopup="menu"
                >
                  <EraserIcon size={16} />
                </button>
                {stripMenuOpen && (
                  <div className="summary-focus-menu">
                    <AiStyleMenu
                      uiLanguage={uiLanguage}
                      level={stripLevel}
                      onLevel={setStripLevel}
                      audience={stripAudience}
                      onAudience={setStripAudience}
                      busy={stripBusy}
                      disabled={!hasSummaryText}
                      onRun={() => void handleStripSummary()}
                    />
                  </div>
                )}
              </div>
              <div className="summary-focus-wrap" ref={focusMenuRef}>
                <button
                  type="button"
                  className={`btn-icon ${focusMenuOpen ? 'is-open' : ''}`}
                  onClick={() => {
                    setStripMenuOpen(false);
                    openSummaryFocusMenu();
                  }}
                  disabled={isUpdatingSummary || stripBusy}
                  title={isUpdatingSummary ? t.updateSummaryBusy : t.updateSummary}
                  aria-expanded={focusMenuOpen}
                  aria-haspopup="menu"
                >
                  <RefreshIcon size={16} />
                </button>
                {focusMenuOpen && (
                  <div className="summary-focus-menu" role="menu">
                    <strong>{t.updateSummaryFocusTitle}</strong>
                    <p>{t.updateSummaryFocusHint}</p>
                    {([
                      ['balanced', t.focusBalanced, t.focusBalancedHint],
                      ['tech', t.focusTech, t.focusTechHint],
                      ['sales', t.focusSales, t.focusSalesHint],
                      ['todos', t.focusTodos, t.focusTodosHint]
                    ] as Array<[SummaryFocus, string, string]>).map(([id, label, hint]) => (
                      <button
                        key={id}
                        type="button"
                        role="menuitem"
                        className={call.summaryFocus === id ? 'is-active' : ''}
                        onClick={() => void handleUpdateSummary(id)}
                      >
                        <span>{label}</span>
                        <small>{hint}</small>
                      </button>
                    ))}
                    <input
                      type="text"
                      value={focusHint}
                      onChange={e => setFocusHint(e.target.value)}
                      placeholder={t.focusCustomPlaceholder}
                      aria-label={t.focusCustomPlaceholder}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="summary-document-body">
            {stripReport && (
              <AiStyleResultBar
                uiLanguage={uiLanguage}
                changes={stripReport.changes}
                uncertainties={stripReport.uncertainties}
                onUndo={handleUndoStripSummary}
                canUndo={Boolean(previousSummary)}
              />
            )}
            {editingSection === 'executive' ? (
              <textarea
                className="summary-edit-area"
                autoFocus
                value={call.summary.executiveSummary}
                onChange={e => handleEditSummary(e.target.value)}
                onBlur={() => setEditingSection(null)}
                title={t.clickToEdit}
              />
            ) : (
              <p
                className="summary-exec"
                role="button"
                tabIndex={0}
                onClick={() => setEditingSection('executive')}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setEditingSection('executive');
                  }
                }}
                title={t.clickToEdit}
              >
                <HighlightedText
                  text={call.summary.executiveSummary}
                  sourceIndex={0}
                  matches={summarySearch.matches}
                  activeIndex={summarySearch.activeIndex}
                />
              </p>
            )}

            <SummaryListSection
              title={t.keyTopics}
              items={call.summary.keyTopics}
              sourceOffset={topicOffset}
              matches={summarySearch.matches}
              activeIndex={summarySearch.activeIndex}
              editing={editingSection === 'keyTopics'}
              onStartEdit={() => setEditingSection('keyTopics')}
              onStopEdit={() => setEditingSection(null)}
              onChange={raw => handleEditSummaryList('keyTopics', raw)}
              clickToEdit={t.clickToEdit}
            />
            <SummaryListSection
              title={t.decisions}
              items={call.summary.decisions}
              sourceOffset={decisionOffset}
              matches={summarySearch.matches}
              activeIndex={summarySearch.activeIndex}
              editing={editingSection === 'decisions'}
              onStartEdit={() => setEditingSection('decisions')}
              onStopEdit={() => setEditingSection(null)}
              onChange={raw => handleEditSummaryList('decisions', raw)}
              clickToEdit={t.clickToEdit}
            />
            <SummaryListSection
              title={t.openQuestions}
              items={call.summary.openQuestions}
              sourceOffset={questionOffset}
              matches={summarySearch.matches}
              activeIndex={summarySearch.activeIndex}
              editing={editingSection === 'openQuestions'}
              onStartEdit={() => setEditingSection('openQuestions')}
              onStopEdit={() => setEditingSection(null)}
              onChange={raw => handleEditSummaryList('openQuestions', raw)}
              clickToEdit={t.clickToEdit}
            />
            <SummaryListSection
              title={t.nextSteps}
              items={call.summary.nextSteps}
              sourceOffset={nextStepOffset}
              matches={summarySearch.matches}
              activeIndex={summarySearch.activeIndex}
              editing={editingSection === 'nextSteps'}
              onStartEdit={() => setEditingSection('nextSteps')}
              onStopEdit={() => setEditingSection(null)}
              onChange={raw => handleEditSummaryList('nextSteps', raw)}
              clickToEdit={t.clickToEdit}
            />
          </div>
        </div>
      )}

      {/* Tab: Action Items */}
      {activeTab === 'todos' && (
        <div className="section-card" style={{ padding: '0.9rem 1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 className="section-title" style={{ margin: 0 }}>
              Action Items (To-Dos)
            </h3>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                value={filterAssignee}
                onChange={e => setFilterAssignee(e.target.value)}
              >
                <option value="all">Alle Personen</option>
                {Array.from(new Set(call.actionItems.map(i => i.assignee))).map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <select
                value={filterPriority}
                onChange={e => setFilterPriority(e.target.value)}
              >
                <option value="all">Alle Prioritäten</option>
                <option value="Hoch">Hoch</option>
                <option value="Mittel">Mittel</option>
                <option value="Niedrig">Niedrig</option>
              </select>

              <button className="btn-primary" onClick={() => setIsAddingTodo(true)} style={{ padding: '0.35rem 0.7rem' }}>
                <PlusIcon size={14} />
                <span>Hinzufügen</span>
              </button>
            </div>
          </div>

          {/* Add Todo Inline Form */}
          {isAddingTodo && (
            <div style={{
              backgroundColor: 'var(--bg-tertiary)',
              padding: '1rem',
              borderRadius: 'var(--radius-sm)',
              marginBottom: '1rem',
              border: '1px solid var(--border-light)'
            }}>
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Aufgabe beschreiben..."
                  style={{ flex: 2, minWidth: 200 }}
                  value={newTask}
                  onChange={e => setNewTask(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Verantwortliche Person"
                  style={{ flex: 1, minWidth: 140 }}
                  value={newAssignee}
                  onChange={e => setNewAssignee(e.target.value)}
                />
                <DueDatePicker
                  className="todo-inline-input"
                  style={{ flex: 1, minWidth: 150 }}
                  value={newDueDate}
                  language={uiLanguage}
                  onChange={setNewDueDate}
                  aria-label={t.dueDatePlaceholder}
                />
                <select
                  value={newPriority}
                  onChange={e => setNewPriority(e.target.value as any)}
                >
                  <option value="Hoch">Hoch</option>
                  <option value="Mittel">Mittel</option>
                  <option value="Niedrig">Niedrig</option>
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button className="btn-secondary" onClick={() => setIsAddingTodo(false)}>Abbrechen</button>
                <button className="btn-primary" onClick={handleAddTodo}>Speichern</button>
              </div>
            </div>
          )}

          {filteredTodos.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '2.5rem 1rem',
              color: 'var(--text-secondary)',
              background: 'var(--bg-tertiary)',
              borderRadius: 'var(--radius-sm)',
              border: '1px dashed var(--border-color)',
              marginTop: '1rem'
            }}>
              <CheckSquareIcon size={32} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
              <p style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                Keine Action Items vorhanden
              </p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: 460, margin: '0 auto 1rem' }}>
                Gemäß KI-Regeln werden nur Aufgaben erfasst, die im Call tatsächlich besprochen wurden. Es wurden keine Aufgaben oder Zuweisungen genannt.
              </p>
              <button className="btn-secondary" onClick={() => setIsAddingTodo(true)}>
                <PlusIcon size={14} />
                <span>Aufgabe manuell hinzufügen</span>
              </button>
            </div>
          ) : (
            <div className="table-scroll">
            <table className="todos-table">
              <thead>
                <tr>
                  <th className="col-check"></th>
                  <th className="col-task">Aufgabe</th>
                  <th className="col-person">Wer</th>
                  <th className="col-due">Fällig</th>
                  <th className="col-prio">Prio</th>
                  <th className="col-actions"></th>
                </tr>
              </thead>
              <tbody>
                {filteredTodos.map(item => (
                  <tr key={item.id} className="todo-row">
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => handleToggleTodo(item.id)}
                        style={{ cursor: 'pointer', width: 15, height: 15 }}
                      />
                    </td>
                    <td className="col-task">
                      <input
                        type="text"
                        className={`todo-inline-input todo-task ${item.completed ? 'completed' : ''}`}
                        value={item.task}
                        title={item.task}
                        onChange={e => handleUpdateTodo(item.id, { task: e.target.value })}
                        onDoubleClick={() => setOpenTodoId(item.id)}
                      />
                    </td>
                    <td className="col-person">
                      <input
                        type="text"
                        className="todo-inline-input"
                        value={item.assignee}
                        onChange={e => handleUpdateTodo(item.id, { assignee: e.target.value })}
                      />
                    </td>
                    <td className="col-due">
                      <DueDatePicker
                        className="todo-inline-input"
                        value={item.dueDate}
                        language={uiLanguage}
                        onChange={dueDate => handleUpdateTodo(item.id, { dueDate })}
                        aria-label={t.dueDatePlaceholder}
                      />
                    </td>
                    <td className="col-prio">
                      <select
                        className="todo-inline-input"
                        value={item.priority}
                        onChange={e => handleUpdateTodo(item.id, { priority: e.target.value as ActionItem['priority'] })}
                      >
                        <option value="Hoch">Hoch</option>
                        <option value="Mittel">Mittel</option>
                        <option value="Niedrig">Niedrig</option>
                      </select>
                    </td>
                    <td className="col-actions">
                      <button
                        className="btn-icon"
                        title={translations[uiLanguage].todos.openTodo}
                        onClick={() => setOpenTodoId(item.id)}
                      >
                        <ExpandIcon size={14} />
                      </button>
                      <button
                        className="btn-icon"
                        title={t.deleteTodo}
                        onClick={() => handleDeleteTodo(item.id)}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
      )}

      {openTodoId && call.actionItems.find(item => item.id === openTodoId) && (
        <TodoCardModal
          item={call.actionItems.find(item => item.id === openTodoId)!}
          callTitle={call.title}
          uiLanguage={uiLanguage}
          onChange={patch => handleUpdateTodo(openTodoId, patch)}
          onClose={() => setOpenTodoId(null)}
          onDelete={() => {
            handleDeleteTodo(openTodoId);
            setOpenTodoId(null);
          }}
        />
      )}
    </div>
  );
};

function SummaryListSection({
  title,
  items,
  sourceOffset,
  matches,
  activeIndex,
  editing,
  onStartEdit,
  onStopEdit,
  onChange,
  clickToEdit
}: {
  title: string;
  items: string[];
  sourceOffset: number;
  matches: { sourceIndex: number; start: number; end: number }[];
  activeIndex: number;
  editing: boolean;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onChange: (raw: string) => void;
  clickToEdit: string;
}) {
  if (editing) {
    return (
      <section className="summary-block">
        <h3>{title}</h3>
        <textarea
          className="summary-edit-area"
          autoFocus
          value={items.join('\n')}
          onChange={e => onChange(e.target.value)}
          onBlur={onStopEdit}
        />
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section
      className="summary-block"
      role="button"
      tabIndex={0}
      onClick={onStartEdit}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onStartEdit();
        }
      }}
      title={clickToEdit}
    >
      <h3>{title}</h3>
      <ul className="bullet-list">
        {items.map((item, i) => (
          <li key={`${sourceOffset}-${i}`}>
            <HighlightedText
              text={item}
              sourceIndex={sourceOffset + i}
              matches={matches}
              activeIndex={activeIndex}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
