import React, { useState, useEffect } from 'react';
import { CallRecord, AppSettings, ActionItem } from './types';
import { initialCalls } from './data/mockData';
import { UiLanguage } from './data/translations';
import { Navbar } from './components/Navbar';
import { Dashboard } from './components/Dashboard';
import { CallDetail } from './components/CallDetail';
import { AllTodosView } from './components/AllTodosView';
import { SettingsView } from './components/SettingsView';
import { NewCallModal } from './components/NewCallModal';
import { NewNoteModal } from './components/NewNoteModal';

const DEFAULT_SETTINGS: AppSettings = {
  aiProvider: 'gemini-cli',
  geminiApiKey: '',
  geminiModel: 'gemini-3.1-flash-lite',
  openaiApiKey: '',
  anthropicApiKey: '',
  whisperApiKey: '',
  defaultLanguage: 'de',
  uiLanguage: 'de',
  defaultExportFormat: 'markdown'
};

export const App: React.FC = () => {
  // Language state
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(() => {
    return (localStorage.getItem('call_summarizer_lang') as UiLanguage) || 'de';
  });

  useEffect(() => {
    localStorage.setItem('call_summarizer_lang', uiLanguage);
    document.documentElement.setAttribute('lang', uiLanguage);
  }, [uiLanguage]);

  // Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('call_summarizer_theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('call_summarizer_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Calls state with LocalStorage
  const [calls, setCalls] = useState<CallRecord[]>(() => {
    const saved = localStorage.getItem('call_summarizer_calls');
    if (saved) {
      try {
        const parsed: CallRecord[] = JSON.parse(saved);
        return parsed.map(c => {
          const isTest =
            c.title.toLowerCase().trim() === 'test' ||
            (c.summary?.executiveSummary && c.summary.executiveSummary.includes('operativen Meilensteine')) ||
            (c.transcript && c.transcript.some(t => t.text.toLowerCase().includes('test test test')));

          if (isTest && c.summary?.executiveSummary && (c.summary.executiveSummary.includes('operativen Meilensteine') || c.summary.executiveSummary.includes('Kernaufgaben zugewiesen') || c.actionItems?.some(a => a.task.includes('Ressourcenplanung')))) {
            return {
              ...c,
              summary: {
                executiveSummary: 'In diesem Call wurde lediglich ein kurzer Audio- und Verbindungstest („Test Test Test“) durchgeführt. Es wurden keine weiteren Themen, Beschlüsse oder Aufgaben besprochen.',
                technicalSummary: `[SALESFORCE TECH SUMMARY]\n📌 Call: ${c.title} | ${c.date}\n👥 Teilnehmer: ${c.participants.join(', ')}\n\n⚙️ KERNAUSSAGEN:\n• Im Call wurde lediglich ein kurzer Audiotest („Test Test Test“) durchgeführt. Keine fachlichen Themen oder Meilensteine besprochen.\n\n🎯 BESCHLÜSSE:\n• Keine Beschlüsse im Call gefasst.\n\n⚠️ OFFENE PUNKTE:\n• Keine Blocker oder offenen Punkte.\n\n✅ NÄCHSTE SCHRITTE / ACTION ITEMS:\n• Keine Aufgaben oder nächsten Schritte definiert.`,
                keyTopics: ['Audiotest / Verbindungstest'],
                decisions: ['Keine Beschlüsse im Call gefasst.'],
                openQuestions: ['Keine offenen Fragen besprochen.'],
                nextSteps: ['Keine weiteren Schritte vereinbart.']
              },
              actionItems: [],
              transcript: [
                {
                  id: 't-1',
                  speaker: c.participants[0] || 'Maximilian Koch',
                  startTime: 0,
                  endTime: c.duration || 15,
                  text: 'Test Test Test'
                }
              ]
            };
          }
          return c;
        });
      } catch (e) {
        console.error('Failed to parse saved calls', e);
      }
    }
    return initialCalls;
  });

  useEffect(() => {
    localStorage.setItem('call_summarizer_calls', JSON.stringify(calls));
  }, [calls]);

  // Settings state with LocalStorage
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('call_summarizer_settings');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse settings', e);
      }
    }
    return DEFAULT_SETTINGS;
  });

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    localStorage.setItem('call_summarizer_settings', JSON.stringify(newSettings));
  };

  const handleResetData = () => {
    setCalls(initialCalls);
    localStorage.setItem('call_summarizer_calls', JSON.stringify(initialCalls));
  };

  // View navigation
  const [currentView, setCurrentView] = useState<'dashboard' | 'todos' | 'settings'>('dashboard');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);

  const selectedCall = calls.find(c => c.id === selectedCallId);

  // Todo count
  const openTodosCount = calls.reduce(
    (acc, c) => acc + c.actionItems.filter(t => !t.completed).length,
    0
  );

  const handleCallCreated = (newCall: CallRecord) => {
    setCalls([newCall, ...calls]);
    setSelectedCallId(newCall.id);
  };

  const handleUpdateCall = (updatedCall: CallRecord) => {
    setCalls(calls.map(c => (c.id === updatedCall.id ? updatedCall : c)));
  };

  const handleDeleteCall = (callId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Möchtest du diesen Call wirklich löschen?')) {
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
            return { ...item, ...next };
          })
        };
      })
    );
  };

  const handleToggleTodo = (callId: string, todoId: string) => {
    handleUpdateTodo(callId, todoId, item => ({ completed: !item.completed }));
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

  return (
    <div className="app-layout">
        <Navbar
        currentView={currentView}
        setCurrentView={(view) => {
          setCurrentView(view);
          setSelectedCallId(null);
        }}
        openNewCallModal={() => setIsModalOpen(true)}
        openNewNoteModal={() => setIsNoteModalOpen(true)}
        openTodosCount={openTodosCount}
        uiLanguage={uiLanguage}
        setUiLanguage={setUiLanguage}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      <main className="main-content">
        {selectedCall ? (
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
        ) : currentView === 'dashboard' ? (
          <Dashboard
            calls={calls}
            onSelectCall={(id) => setSelectedCallId(id)}
            onDeleteCall={handleDeleteCall}
            uiLanguage={uiLanguage}
          />
        ) : currentView === 'todos' ? (
          <AllTodosView
            calls={calls}
            onToggleTodo={handleToggleTodo}
            onUpdateTodo={handleUpdateTodo}
            onDeleteTodo={handleDeleteTodo}
            onSelectCall={(id) => setSelectedCallId(id)}
            uiLanguage={uiLanguage}
          />
        ) : (
          <SettingsView
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onResetData={handleResetData}
            uiLanguage={uiLanguage}
            onLanguageChange={(lang) => setUiLanguage(lang)}
            theme={theme}
            toggleTheme={toggleTheme}
          />
        )}
      </main>

      <NewCallModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onRequestOpen={() => setIsModalOpen(true)}
        onCallCreated={handleCallCreated}
        onUpdateSettings={patch => handleSaveSettings({ ...settings, ...patch })}
        settings={settings}
        uiLanguage={uiLanguage}
      />

      <NewNoteModal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        onNoteCreated={handleCallCreated}
        uiLanguage={uiLanguage}
      />
    </div>
  );
};

export default App;
