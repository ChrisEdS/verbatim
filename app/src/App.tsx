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
import {
  applyCallActionItems,
  applyTodoPatch,
  detachCallFromTodos,
  loadStandaloneTodos,
  mergeCallsIntoTodos,
  newActionItem,
  normalizeCallTodos,
  toCallActionItem,
  TODO_INBOX_ID
} from './services/todos';
import { purgeCallAudio, sanitizeCallForStorage } from './services/calls';
import { translations, UiLanguage } from './data/translations';
import {
  loadJson,
  loadRecordingConsent,
  saveJson,
  saveRecordingConsent,
  STANDALONE_TODOS_KEY,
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

function loadPersistedCalls(): CallRecord[] {
  const saved = loadJson<CallRecord[] | null>('call_summarizer_calls', null);
  if (!saved?.length) return [];
  return saved
    .filter(call => !call.isSample)
    .map(call =>
      normalizeCallTodos(
        sanitizeCallForStorage({
          ...call,
          isSample: undefined,
          participants: normalizeParticipants(call.participants)
        })
      )
    );
}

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
  const [calls, setCalls] = useState<CallRecord[]>(() =>
    loadPersistedCalls().filter(call => call.id !== TODO_INBOX_ID)
  );
  const [todos, setTodos] = useState<ActionItem[]>(() => {
    const persisted = loadPersistedCalls();
    const visible = persisted.filter(call => call.id !== TODO_INBOX_ID);
    const inbox = persisted.find(call => call.id === TODO_INBOX_ID);
    return mergeCallsIntoTodos(loadStandaloneTodos(inbox?.actionItems), visible);
  });

  const callsRef = useRef(calls);
  callsRef.current = calls;
  const todosRef = useRef(todos);
  todosRef.current = todos;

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

  const writeTodos = (next: ActionItem[]) => {
    todosRef.current = next;
    try {
      saveJson(STANDALONE_TODOS_KEY, next);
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
      saveJson(STANDALONE_TODOS_KEY, todos);
      setStorageError(null);
    } catch (err) {
      const msg =
        err instanceof StorageQuotaError
          ? translations[uiLanguage].common.storageFull
          : translations[uiLanguage].common.storageSaveFailed;
      setStorageError(msg);
    }
  }, [todos, uiLanguage]);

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

  const openTodosCount = todos.filter(item => !item.completed).length;

  const persistTodos = (next: ActionItem[]) => {
    writeTodos(next);
    setTodos(next);
  };

  const handleCallCreated = (newCall: CallRecord) => {
    const normalized = normalizeCallTodos(newCall);
    const next = [normalized, ...callsRef.current.filter(call => call.id !== normalized.id)];
    writeCalls(next);
    setCalls(next);
    persistTodos(applyCallActionItems(todosRef.current, normalized));
    setSelectedCallId(normalized.id);
    setCurrentView('dashboard');
  };

  const handleUpdateCall = (updatedCall: CallRecord) => {
    const normalized = normalizeCallTodos(updatedCall);
    const next = callsRef.current.some(call => call.id === normalized.id)
      ? callsRef.current.map(call => (call.id === normalized.id ? normalized : call))
      : [normalized, ...callsRef.current];
    writeCalls(next);
    setCalls(next);
    persistTodos(applyCallActionItems(todosRef.current, normalized));
  };

  const handleDeleteCall = (callId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm(translations[uiLanguage].dashboard.deleteConfirm)) {
      const found = calls.find(c => c.id === callId);
      if (found) void purgeCallAudio(found);
      setCalls(calls.filter(c => c.id !== callId));
      persistTodos(detachCallFromTodos(todosRef.current, callId));
      if (selectedCallId === callId) {
        setSelectedCallId(null);
      }
    }
  };

  const handleUpdateTodo = (
    todoId: string,
    patch: Partial<ActionItem> | ((item: ActionItem) => Partial<ActionItem>)
  ) => {
    const current = todosRef.current.find(item => item.id === todoId);
    if (!current) return;
    const applied = applyTodoPatch(current, typeof patch === 'function' ? patch(current) : patch);
    const sourceCall = current.sourceCallId
      ? callsRef.current.find(call => call.id === current.sourceCallId)
      : undefined;

    if (sourceCall) {
      handleUpdateCall({
        ...sourceCall,
        actionItems: sourceCall.actionItems.map(item =>
          item.id === todoId ? toCallActionItem(applied) : item
        )
      });
      return;
    }

    persistTodos(todosRef.current.map(item => (item.id === todoId ? applied : item)));
  };

  const handleToggleTodo = (todoId: string) => {
    handleUpdateTodo(todoId, item => ({
      completed: !item.completed,
      status: item.completed ? 'open' : 'done'
    }));
  };

  const handleDeleteTodo = (todoId: string) => {
    const current = todosRef.current.find(item => item.id === todoId);
    const sourceCall = current?.sourceCallId
      ? callsRef.current.find(call => call.id === current.sourceCallId)
      : undefined;

    if (sourceCall) {
      handleUpdateCall({
        ...sourceCall,
        actionItems: sourceCall.actionItems.filter(item => item.id !== todoId)
      });
      return;
    }

    persistTodos(todosRef.current.filter(item => item.id !== todoId));
  };

  const handleAddTodo = (task = '') => {
    const item = newActionItem(task, uiLanguage);
    persistTodos([...todosRef.current, item]);
    return item;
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
            todos={todos}
            calls={calls}
            onToggleTodo={handleToggleTodo}
            onUpdateTodo={handleUpdateTodo}
            onDeleteTodo={handleDeleteTodo}
            onAddTodo={handleAddTodo}
            onSelectCall={id => setSelectedCallId(id)}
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
            onNewCall={() => void openNewCallModal()}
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
