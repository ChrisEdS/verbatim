import React, { useState, useEffect } from 'react';
import { AppSettings, CallRecord, ActionItem } from '../types';
import { UiLanguage, translations } from '../data/translations';
import { GeminiError, translateCallWithGemini } from '../services/gemini';
import { buildSharedNote, MAILTO_SAFE_LENGTH, mailtoUrl } from '../services/share';
import { createTrelloBoardForCall, hasTrelloCredentials, TrelloError } from '../services/trello';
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
  SalesforceIcon,
  TrashIcon
} from './Icons';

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
  const [activeTab, setActiveTab] = useState<'summary' | 'todos' | 'transcript'>('summary');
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

  // New todo inputs
  const [isAddingTodo, setIsAddingTodo] = useState(false);
  const [newTask, setNewTask] = useState('');
  const [newAssignee, setNewAssignee] = useState(call.participants[0] || 'Nicht festgelegt');
  const [newDueDate, setNewDueDate] = useState('20. Dezember 2026');
  const [newPriority, setNewPriority] = useState<'Hoch' | 'Mittel' | 'Niedrig'>('Mittel');

  // Audio playback ticker / real audio element
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (call.audioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(() => setIsPlaying(false));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, call.audioUrl]);

  useEffect(() => {
    let timer: any = null;
    if (isPlaying && !call.audioUrl) {
      timer = setInterval(() => {
        setCurrentTime(t => {
          if (t >= call.duration) {
            setIsPlaying(false);
            return 0;
          }
          return t + 1;
        });
      }, 1000);
    } else {
      clearInterval(timer);
    }
    return () => clearInterval(timer);
  }, [isPlaying, call.duration, call.audioUrl]);

  // Toggle todo completion
  const handleToggleTodo = (todoId: string) => {
    const updatedActionItems = call.actionItems.map(item =>
      item.id === todoId ? { ...item, completed: !item.completed } : item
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
      dueDate: newDueDate || 'Nicht festgelegt',
      priority: newPriority,
      completed: false
    };
    onUpdateCall({ ...call, actionItems: [...call.actionItems, newTodo] });
    setNewTask('');
    setIsAddingTodo(false);
  };

  const handleUpdateTodo = (todoId: string, patch: Partial<ActionItem>) => {
    onUpdateCall({
      ...call,
      actionItems: call.actionItems.map(item =>
        item.id === todoId ? { ...item, ...patch } : item
      )
    });
  };

  const handleDeleteTodo = (todoId: string) => {
    onUpdateCall({
      ...call,
      actionItems: call.actionItems.filter(item => item.id !== todoId)
    });
  };

  // Edit executive summary
  const handleEditSummary = (newText: string) => {
    onUpdateCall({
      ...call,
      summary: {
        ...call.summary,
        executiveSummary: newText
      }
    });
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
    const topicsStr = call.summary.keyTopics.length > 0 ? call.summary.keyTopics.map(t => `• ${t}`).join('\n') : '• Keine spezifischen Themen';
    const decisionsStr = call.summary.decisions.length > 0 ? call.summary.decisions.map(d => `• ${d}`).join('\n') : '• Keine Beschlüsse im Call';
    const questionsStr = call.summary.openQuestions.length > 0
      ? call.summary.openQuestions.map(q => `• ${q}`).join('\n')
      : '• Keine offenen Blocker';
    const todosStr = call.actionItems.length > 0
      ? call.actionItems.slice(0, 3).map(a => `• [${a.priority}] ${a.task} (${a.assignee})`).join('\n')
      : '• Keine Action Items definiert';

    return `[SALESFORCE TECH SUMMARY]
📌 Call: ${call.title} | ${call.date}
👥 Teilnehmer: ${call.participants.join(', ')}

⚙️ KERNAUSSAGEN:
${call.summary.executiveSummary}

🎯 BESCHLÜSSE / ERKENNTNISSE:
${decisionsStr}

⚠️ OFFENE PUNKTE / BLOCKER:
${questionsStr}

✅ NEXT STEPS:
${todosStr}`;
  };

  const technicalSummaryText = getSalesforceSummaryText();

  const handleEditTechnicalSummary = (newText: string) => {
    onUpdateCall({
      ...call,
      summary: {
        ...call.summary,
        technicalSummary: newText
      }
    });
  };

  const handleCopySalesforce = () => {
    navigator.clipboard?.writeText(technicalSummaryText);
    showNotification('Technische Summary für Salesforce in die Zwischenablage kopiert!');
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

  // Filtered action items
  const filteredTodos = call.actionItems.filter(item => {
    const matchesAssignee = filterAssignee === 'all' || item.assignee === filterAssignee;
    const matchesPriority = filterPriority === 'all' || item.priority === filterPriority;
    return matchesAssignee && matchesPriority;
  });

  return (
    <div>
      {emailOpen && (
        <div className="modal-overlay" onClick={() => setEmailOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <h2 className="modal-title">{t.emailText}</h2>
              <button className="btn-icon" onClick={() => setEmailOpen(false)}>✕</button>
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
                <button className="btn-secondary" onClick={() => setEmailOpen(false)}>{t.cancel}</button>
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
          backgroundColor: 'var(--success)',
          color: 'white',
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
              <span>
                <CalendarIcon size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                {call.date}
              </span>
              <span>
                <ClockIcon size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                {call.audioDurationFormatted || formatSec(call.duration)}
              </span>
              <span>
                <UsersIcon size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                {call.participants.join(', ')}
              </span>
            </div>
          </div>

          <div className="detail-actions">
            <select
              value={activeLanguage}
              onChange={e => handleLanguageChange(e.target.value as 'de' | 'en')}
              disabled={isTranslating}
              style={{ height: 36 }}
              title={t.summaryLangLabel}
            >
              <option value="de">Deutsch (DE)</option>
              <option value="en">English (EN)</option>
            </select>
            {isTranslating && (
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {uiLanguage === 'en' ? 'Translating…' : 'Übersetze…'}
              </span>
            )}

            <button className="btn-secondary" onClick={handleCopyNote} title={t.copyNote}>
              <CopyIcon size={16} />
              <span>{t.copyNote}</span>
            </button>

            <button className="btn-secondary" onClick={handleOpenEmailDraft} title={t.emailText}>
              <ShareIcon size={16} />
              <span>{t.emailText}</span>
            </button>

            <button className="btn-secondary" onClick={handleExportMarkdown} title={t.markdown}>
              <DownloadIcon size={16} />
              <span>{t.markdown}</span>
            </button>

            <button className="btn-secondary" onClick={handlePrintPDF} title={t.pdf}>
              <span>{t.pdf}</span>
            </button>

            <button
              className="btn-secondary"
              onClick={handleTrello}
              disabled={trelloBusy}
              title={t.trelloBoard}
            >
              <span>{call.trelloBoardUrl ? (uiLanguage === 'en' ? 'Open Trello' : 'Trello öffnen') : t.trelloBoard}</span>
            </button>

            <button className="btn-secondary" onClick={handleCopySalesforce} title="Technische Summary für Salesforce kopieren">
              <SalesforceIcon size={16} style={{ color: '#00a1e0' }} />
              <span>{t.salesforcePost}</span>
            </button>
          </div>
        </div>
      </div>

      {(call.audioUrl || call.duration > 0) && (
      <div className="audio-player-card">
        {call.audioUrl && (
          <audio
            ref={audioRef}
            src={call.audioUrl}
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
          className="player-play-btn"
          onClick={() => setIsPlaying(!isPlaying)}
          title={isPlaying ? 'Pause' : 'Abspielen'}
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

      {/* Tabs */}
      <div className="tabs-container">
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

        <button
          className={`tab-btn ${activeTab === 'transcript' ? 'active' : ''}`}
          onClick={() => setActiveTab('transcript')}
        >
          <ClockIcon size={16} />
          <span>{t.tabTranscript}</span>
        </button>
      </div>

      {/* Tab: Summary */}
      {activeTab === 'summary' && (
        <div className="print-summary">
          <div className="section-card">
            <h3 className="section-title">{t.notes}</h3>
            <textarea
              style={{ width: '100%', minHeight: 110, lineHeight: 1.6 }}
              placeholder={t.notesPlaceholder}
              value={call.notes || ''}
              onChange={e => onUpdateCall({ ...call, notes: e.target.value })}
            />
          </div>

          {/* Executive Summary */}
          <div className="section-card">
            <h3 className="section-title">
              <SparklesIcon size={18} style={{ color: 'var(--accent)' }} />
              Kurzfassung (Executive Summary)
            </h3>
            <textarea
              style={{ width: '100%', minHeight: 90, lineHeight: 1.6 }}
              value={call.summary.executiveSummary}
              onChange={e => handleEditSummary(e.target.value)}
              title="Klicken zum Bearbeiten der Zusammenfassung"
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
              Maximal 5 Sätze. Regeln für die KI: Nur gesagte Inhalte, keine Halluzinationen.
            </p>
          </div>

          {/* Technical Summary for Salesforce */}
          <div className="section-card" style={{ borderLeft: '4px solid #00a1e0', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h3 className="section-title" style={{ margin: 0, color: 'var(--text-primary)' }}>
                  <SalesforceIcon size={20} style={{ color: '#00a1e0' }} />
                  Technische Summary (Salesforce CRM)
                </h3>
                <span className="badge badge-blue">Chatter / Notes Ready</span>
                <span className="badge badge-green">Kompakt & Strukturiert</span>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  className="btn-secondary"
                  onClick={handleCopySalesforce}
                  title="In Zwischenablage kopieren für Salesforce"
                >
                  <CopyIcon size={16} />
                  <span>Für Salesforce kopieren</span>
                </button>
              </div>
            </div>

            <textarea
              style={{
                width: '100%',
                minHeight: 160,
                lineHeight: 1.6,
                fontFamily: 'var(--font-mono)',
                fontSize: '0.84rem',
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                padding: '0.85rem 1rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)'
              }}
              value={technicalSummaryText}
              onChange={e => handleEditTechnicalSummary(e.target.value)}
              placeholder="Technische Zusammenfassung für Salesforce..."
              title="Klicken zum Bearbeiten der technischen Zusammenfassung"
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span>
                Format optimiert für Salesforce Chatter, Opportunity Notes, Activity Timeline & Technical Case Logs.
              </span>
              <span>
                {technicalSummaryText.split(/\s+/).filter(Boolean).length} Wörter • {technicalSummaryText.length} Zeichen
              </span>
            </div>
          </div>

          {/* Key Topics & Decisions Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
            <div className="section-card">
              <h3 className="section-title">Wichtigste Themen</h3>
              <ul className="bullet-list">
                {call.summary.keyTopics.map((topic, i) => (
                  <li key={i}>{topic}</li>
                ))}
              </ul>
            </div>

            <div className="section-card">
              <h3 className="section-title">Entscheidungen</h3>
              <ul className="bullet-list">
                {call.summary.decisions.map((decision, i) => (
                  <li key={i} style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                    {decision}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Open Questions & Next Steps Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
            <div className="section-card">
              <h3 className="section-title" style={{ color: 'var(--warning)' }}>
                Offene Fragen & Risiken
              </h3>
              <ul className="bullet-list">
                {call.summary.openQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>

            <div className="section-card">
              <h3 className="section-title" style={{ color: 'var(--success)' }}>
                Nächste Schritte
              </h3>
              <ul className="bullet-list">
                {call.summary.nextSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Action Items */}
      {activeTab === 'todos' && (
        <div className="section-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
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

              <button className="btn-primary" onClick={() => setIsAddingTodo(true)}>
                <PlusIcon size={16} />
                <span>To-Do hinzufügen</span>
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
                <input
                  type="text"
                  placeholder="Fälligkeitsdatum"
                  style={{ flex: 1, minWidth: 130 }}
                  value={newDueDate}
                  onChange={e => setNewDueDate(e.target.value)}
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
                  <th style={{ width: 40 }}>Status</th>
                  <th>Aufgabe</th>
                  <th>Verantwortliche Person</th>
                  <th>Fälligkeitsdatum</th>
                  <th>Priorität</th>
                  <th style={{ width: 40 }}></th>
                </tr>
              </thead>
              <tbody>
                {filteredTodos.map(item => (
                  <tr key={item.id} className="todo-row">
                    <td>
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => handleToggleTodo(item.id)}
                        style={{ cursor: 'pointer', width: 16, height: 16 }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className={`todo-task ${item.completed ? 'completed' : ''}`}
                        style={{ width: '100%', background: 'transparent', border: '1px solid transparent' }}
                        value={item.task}
                        onChange={e => handleUpdateTodo(item.id, { task: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        style={{ width: '100%', background: 'transparent', border: '1px solid transparent' }}
                        value={item.assignee}
                        onChange={e => handleUpdateTodo(item.id, { assignee: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        style={{ width: '100%', background: 'transparent', border: '1px solid transparent' }}
                        value={item.dueDate}
                        onChange={e => handleUpdateTodo(item.id, { dueDate: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        value={item.priority}
                        onChange={e => handleUpdateTodo(item.id, { priority: e.target.value as ActionItem['priority'] })}
                      >
                        <option value="Hoch">Hoch</option>
                        <option value="Mittel">Mittel</option>
                        <option value="Niedrig">Niedrig</option>
                      </select>
                    </td>
                    <td>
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

      {/* Tab: Transcript & Diarization */}
      {activeTab === 'transcript' && (
        <div className="section-card">
          <div className="section-heading-row">
            <h3 className="section-title" style={{ margin: 0 }}>
              Transkript mit Sprecher-Trennung (Diarization)
            </h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Klicke auf einen Abschnitt, um Audio dorthin zu springen
            </span>
          </div>

          <div className="transcript-list">
            {call.transcript.map(seg => {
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
                  <p className="segment-text">{seg.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
