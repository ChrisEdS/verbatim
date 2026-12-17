import React, { useState, useEffect, useRef } from 'react';
import { CallRecord, AppSettings, ActionItem, AppView } from './types';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_LOCAL_BASE_URL,
  DEFAULT_LOCAL_MODEL,
  DEFAULT_OPENAI_MODEL,
  normalizeAiProvider
} from './data/aiProviders';
import { normalizeParticipants } from './services/participants';
import { applyTodoPatch, normalizeCallTodos } from './services/todos';
import { purgeCallAudio, sanitizeCallForStorage } from './services/calls';
import { initialCalls } from './data/mockData';
import { translations, UiLanguage } from './data/translations';
import {
  loadJson,
  loadRecordingConsent,
  saveJson,
  saveRecordingConsent,
  StorageQuotaError
} from './services/storage';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { CallDetail } from './components/CallDetail';
import { AllTodosView } from './components/AllTodosView';
import { SettingsView } from './components/SettingsView';
import { NewCallModal } from './components/NewCallModal';
import { NewNoteModal } from './components/NewNoteModal';
import { DictationHome } from './components/DictationHome';
import { DictionaryView } from './components/DictionaryView';
import { SnippetsView } from './components/SnippetsView';
import { StyleView } from './components/StyleView';
import { ScratchpadView } from './components/ScratchpadView';
import { AiStyleView } from './components/AiStyleView';
import { PromptStudioView } from './components/PromptStudioView';
import { DictationBar } from './components/DictationBar';
import { DictationProvider } from './context/DictationContext';
import { clearLiveRecording, hydrateLiveRecording, liveHasUnsavedDraft } from './services/liveRecordingSession';

const DEFAULT_SETTINGS: AppSettings = {
  aiProvider: 'gemini-cli',
  geminiApiKey: '',
  geminiModel: 'gemini-3.1-flash-lite',
  openaiApiKey: '',
  openaiModel: DEFAULT_OPENAI_MODEL,
  anthropicApiKey: '',
  anthropicModel: DEFAULT_ANTHROPIC_MODEL,
  localBaseUrl: DEFAULT_LOCAL_BASE_URL,
  localModel: DEFAULT_LOCAL_MODEL,
  defaultLanguage: 'de',
  uiLanguage: 'de',
  defaultExportFormat: 'markdown',
  autoDeleteAudio: false
};

export const App: React.FC = () => {
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(() => {
    return (localStorage.getItem('call_summarizer_lang') as UiLanguage) || 'de';
  });

  useEffect(() => {
    localStorage.setItem('call_summarizer_lang', uiLanguage);
    document.documentElement.setAttribute('lang', uiLanguage);
  }, [uiLanguage]);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('call_summarizer_theme') as 'dark' | 'light') || 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('call_summarizer_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [storageError, setStorageError] = useState<string | null>(null);
  const [recordingConsent, setRecordingConsent] = useState(loadRecordingConsent);

  const [restoredLive, setRestoredLive] = useState(false);
  const [calls, setCalls] = useState<CallRecord[]>(() => {
    const saved = loadJson<CallRecord[] | null>('call_summarizer_calls', null);
    const samplesById = new Map(initialCalls.map(call => [call.id, call]));
    if (saved?.length) {
      return saved.map(c => {
        const sample = c.isSample ? samplesById.get(c.id) : undefined;
        const base = sample ?? c;
        return normalizeCallTodos(
          sanitizeCallForStorage({
            ...base,
            isSample: Boolean(sample) || c.isSample,
            participants: normalizeParticipants(base.participants)
          })
        );
      });
    }
    return initialCalls.map(c => normalizeCallTodos({ ...c, isSample: true }));
  });

  const callsRef = useRef(calls);
  callsRef.current = calls;

  const writeCalls = (next: CallRecord[]) => {
    callsRef.current = next;
    try {
      saveJson('call_summarizer_calls', next.map(sanitizeCallForStorage));
      setStorageError(null);
    } catch (err) {
      const msg =
        err instanceof StorageQuotaError
          ? translations[uiLanguage].common.storageFull
          : translations[uiLanguage].common.storageSaveFailed;
      setStorageError(msg);
    }
  };

  useEffect(() => {
    try {
      saveJson(
        'call_summarizer_calls',
        calls.map(sanitizeCallForStorage)
      );
      setStorageError(null);
    } catch (err) {
      const msg =
        err instanceof StorageQuotaError
          ? translations[uiLanguage].common.storageFull
          : translations[uiLanguage].common.storageSaveFailed;
      setStorageError(msg);
    }
  }, [calls, uiLanguage]);

  useEffect(() => {
    void hydrateLiveRecording().then(snap => {
      if (liveHasUnsavedDraft(snap)) setRestoredLive(true);
    });
  }, []);

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = loadJson<Partial<AppSettings> | null>('call_summarizer_settings', null);
    if (saved) {
      return { ...DEFAULT_SETTINGS, ...saved, aiProvider: normalizeAiProvider(saved.aiProvider) };
    }
    return DEFAULT_SETTINGS;
  });

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    try {
      saveJson('call_summarizer_settings', newSettings);
    } catch {
      setStorageError(translations[uiLanguage].common.storageFull);
    }
  };

  const grantRecordingConsent = (value: boolean) => {
    setRecordingConsent(value);
    saveRecordingConsent(value);
  };

  const handleResetData = () => {
    const reset = initialCalls.map(c => normalizeCallTodos({ ...c, isSample: true }));
    setCalls(reset);
    try {
      saveJson('call_summarizer_calls', reset.map(sanitizeCallForStorage));
    } catch {
      setStorageError(translations[uiLanguage].common.storageFull);
    }
  };

  const [currentView, setCurrentView] = useState<AppView>('home');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [callModalIntent, setCallModalIntent] = useState<'new' | 'resume'>('new');
  const [callModalNonce, setCallModalNonce] = useState(0);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const newCallOpenLock = useRef(false);

  const openNewCallModal = async () => {
    if (newCallOpenLock.current) return;
    newCallOpenLock.current = true;
    try {
      const snap = await hydrateLiveRecording();
      if (liveHasUnsavedDraft(snap)) {
        setRestoredLive(false);
        setCallModalIntent('resume');
        setCallModalNonce(n => n + 1);
        setIsModalOpen(true);
        return;
      }
      setCallModalIntent('new');
      setCallModalNonce(n => n + 1);
      setIsModalOpen(true);
    } finally {
      newCallOpenLock.current = false;
    }
  };

  const resumeCallModal = () => {
    setCallModalIntent('resume');
    setIsModalOpen(true);
  };

  const openNewCallModalRef = useRef(openNewCallModal);
  openNewCallModalRef.current = openNewCallModal;

  useEffect(() => {
    const api = window.desktop;
    api?.onNav?.(view => {
      if (view === 'settings') {
        setSelectedCallId(null);
        setCurrentView('settings');
      }
      if (view === 'dashboard') {
        setSelectedCallId(null);
        setCurrentView('dashboard');
      }
      if (view === 'todos') {
        setSelectedCallId(null);
        setCurrentView('todos');
      }
    });
    api?.onAction?.(action => {
      if (action === 'new-call') void openNewCallModalRef.current();
      if (action === 'shortcuts') {
        window.alert(translations[uiLanguage].settings.shortcutsHelp);
      }
      if (action === 'gdpr' || action === 'google-cli' || action === 'settings') {
        setSelectedCallId(null);
        setCurrentView('settings');
      }
    });
  }, [uiLanguage]);

  const selectedCall = calls.find(c => c.id === selectedCallId);

  const openTodosCount = calls.reduce(
    (acc, c) => acc + c.actionItems.filter(t => !t.completed).length,
    0
  );

  const handleCallCreated = (newCall: CallRecord) => {
    const next = [normalizeCallTodos(newCall), ...callsRef.current.filter(call => call.id !== newCall.id)];
    writeCalls(next);
    setCalls(next);
    setSelectedCallId(newCall.id);
    setCurrentView('dashboard');
  };

  const handleUpdateCall = (updatedCall: CallRecord) => {
    const normalized = normalizeCallTodos(updatedCall);
    const next = callsRef.current.some(call => call.id === normalized.id)
      ? callsRef.current.map(call => (call.id === normalized.id ? normalized : call))
      : [normalized, ...callsRef.current];
    writeCalls(next);
    setCalls(next);
  };

  const handleDeleteCall = (callId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm(translations[uiLanguage].dashboard.deleteConfirm)) {
      const found = calls.find(c => c.id === callId);
      if (found) void purgeCallAudio(found);
      setCalls(calls.filter(c => c.id !== callId));
      if (selectedCallId === callId) {
        setSelectedCallId(null);
      }
    }
  };

  const handleUpdateTodo = (
    callId: string,
    todoId: string,
    patch: Partial<ActionItem> | ((item: ActionItem) => Partial<ActionItem>)
  ) => {
    setCalls(prevCalls =>
      prevCalls.map(c => {
        if (c.id !== callId) return c;
        return {
          ...c,
          actionItems: c.actionItems.map(item => {
            if (item.id !== todoId) return item;
            const next = typeof patch === 'function' ? patch(item) : patch;
            return applyTodoPatch(item, next);
          })
        };
      })
    );
  };

  const handleToggleTodo = (callId: string, todoId: string) => {
    handleUpdateTodo(callId, todoId, item => ({
      completed: !item.completed,
      status: item.completed ? 'open' : 'done'
    }));
  };

  const handleDeleteTodo = (callId: string, todoId: string) => {
    setCalls(prevCalls =>
      prevCalls.map(c => {
        if (c.id !== callId) return c;
        return {
          ...c,
          actionItems: c.actionItems.filter(item => item.id !== todoId)
        };
      })
    );
  };

  const userName = settings.googleCliAuth?.userName || settings.googleCliAuth?.email?.split('@')[0];

  const renderMain = () => {
    if (selectedCall) {
      return (
        <CallDetail
          call={selectedCall}
          onBack={() => setSelectedCallId(null)}
          onUpdateCall={handleUpdateCall}
          uiLanguage={uiLanguage}
          settings={settings}
          onOpenSettings={() => {
            setSelectedCallId(null);
            setCurrentView('settings');
          }}
        />
      );
    }

    switch (currentView) {
      case 'home':
        return (
          <DictationHome
            uiLanguage={uiLanguage}
            userName={userName}
          />
        );
      case 'todos':
        return (
          <AllTodosView
            calls={calls}
            onToggleTodo={handleToggleTodo}
            onUpdateTodo={handleUpdateTodo}
            onDeleteTodo={handleDeleteTodo}
            onSelectCall={(id) => setSelectedCallId(id)}
            uiLanguage={uiLanguage}
          />
        );
      case 'dictionary':
        return <DictionaryView uiLanguage={uiLanguage} />;
      case 'snippets':
        return <SnippetsView uiLanguage={uiLanguage} />;
      case 'style':
        return <StyleView uiLanguage={uiLanguage} />;
      case 'scratchpad':
        return <ScratchpadView uiLanguage={uiLanguage} settings={settings} />;
      case 'aiStyle':
        return <AiStyleView uiLanguage={uiLanguage} settings={settings} />;
      case 'promptStudio':
        return <PromptStudioView uiLanguage={uiLanguage} settings={settings} />;
      case 'settings':
        return (
          <SettingsView
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onResetData={handleResetData}
            uiLanguage={uiLanguage}
            onLanguageChange={(lang) => setUiLanguage(lang)}
            theme={theme}
            toggleTheme={toggleTheme}
          />
        );
      default:
        return (
          <Dashboard
            calls={calls}
            onSelectCall={(id) => setSelectedCallId(id)}
            onDeleteCall={handleDeleteCall}
            uiLanguage={uiLanguage}
          />
        );
    }
  };

  return (
    <DictationProvider
      settings={settings}
      uiLanguage={uiLanguage}
      recordingConsent={recordingConsent}
      onRecordingConsentChange={grantRecordingConsent}
    >
      <div className="app-layout">
        {restoredLive && !isModalOpen && (
          <div className="app-restore-banner" role="status">
            <span>{translations[uiLanguage].newCall.restoredBanner}</span>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setRestoredLive(false);
                setCallModalIntent('resume');
                setCallModalNonce(n => n + 1);
                setIsModalOpen(true);
              }}
            >
              {translations[uiLanguage].newCall.restoredResume}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setRestoredLive(false);
                void clearLiveRecording();
              }}
            >
              {translations[uiLanguage].newCall.restoredDiscard}
            </button>
          </div>
        )}
        {storageError && (
          <div className="app-storage-error" role="alert">
            {storageError}
            <button type="button" className="btn-icon" onClick={() => setStorageError(null)} aria-label={translations[uiLanguage].common.dismiss}>
              ✕
            </button>
          </div>
        )}
        <Sidebar
          currentView={currentView}
          setCurrentView={(view) => {
            setCurrentView(view);
            setSelectedCallId(null);
          }}
          openNewCallModal={() => void openNewCallModal()}
          openNewNoteModal={() => setIsNoteModalOpen(true)}
          openTodosCount={openTodosCount}
          uiLanguage={uiLanguage}
          setUiLanguage={setUiLanguage}
          theme={theme}
          toggleTheme={toggleTheme}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
        />

        <main className="main-content">
          {renderMain()}
        </main>

        <NewCallModal
          isOpen={isModalOpen}
          openIntent={callModalIntent}
          openNonce={callModalNonce}
          onClose={() => setIsModalOpen(false)}
          onRequestOpen={resumeCallModal}
          onCallCreated={handleCallCreated}
          onUpdateCall={handleUpdateCall}
          onUpdateSettings={patch => handleSaveSettings({ ...settings, ...patch })}
          settings={settings}
          uiLanguage={uiLanguage}
          recordingConsent={recordingConsent}
          onRecordingConsentChange={grantRecordingConsent}
        />

        <NewNoteModal
          isOpen={isNoteModalOpen}
          onClose={() => setIsNoteModalOpen(false)}
          onNoteCreated={handleCallCreated}
          uiLanguage={uiLanguage}
        />

        <DictationBar uiLanguage={uiLanguage} />
      </div>
    </DictationProvider>
  );
};

export default App;
