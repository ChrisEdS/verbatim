import React, { useState, useEffect } from 'react';
import { CallRecord, AppSettings, ActionItem, AppView } from './types';
import { firstParticipantName, formatParticipantList, normalizeParticipants } from './services/participants';
import { applyTodoPatch, normalizeCallTodos } from './services/todos';
import { initialCalls } from './data/mockData';
import { UiLanguage } from './data/translations';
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
import { DictationBar } from './components/DictationBar';
import { DictationProvider } from './context/DictationContext';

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

  const [calls, setCalls] = useState<CallRecord[]>(() => {
    const saved = localStorage.getItem('call_summarizer_calls');
    if (saved) {
      try {
        const parsed: CallRecord[] = JSON.parse(saved);
        return parsed.map(c => {
          c = normalizeCallTodos({ ...c, participants: normalizeParticipants(c.participants) });
          const isTest =
            c.title.toLowerCase().trim() === 'test' ||
            (c.summary?.executiveSummary && c.summary.executiveSummary.includes('operativen Meilensteine')) ||
            (c.transcript && c.transcript.some(t => t.text.toLowerCase().includes('test test test')));

          if (isTest && c.summary?.executiveSummary && (c.summary.executiveSummary.includes('operativen Meilensteine') || c.summary.executiveSummary.includes('Kernaufgaben zugewiesen') || c.actionItems?.some(a => a.task.includes('Ressourcenplanung')))) {
            return {
              ...c,
              summary: {
                executiveSummary: 'In diesem Call wurde lediglich ein kurzer Audio- und Verbindungstest („Test Test Test“) durchgeführt. Es wurden keine weiteren Themen, Beschlüsse oder Aufgaben besprochen.',
                technicalSummary: `[SALESFORCE TECH SUMMARY]\n📌 Call: ${c.title} | ${c.date}\n👥 Teilnehmer: ${formatParticipantList(c.participants)}\n\n⚙️ KERNAUSSAGEN:\n• Im Call wurde lediglich ein kurzer Audiotest („Test Test Test“) durchgeführt. Keine fachlichen Themen oder Meilensteine besprochen.\n\n🎯 BESCHLÜSSE:\n• Keine Beschlüsse im Call gefasst.\n\n⚠️ OFFENE PUNKTE:\n• Keine Blocker oder offenen Punkte.\n\n✅ NÄCHSTE SCHRITTE / ACTION ITEMS:\n• Keine Aufgaben oder nächsten Schritte definiert.`,
                keyTopics: ['Audiotest / Verbindungstest'],
                decisions: ['Keine Beschlüsse im Call gefasst.'],
                openQuestions: ['Keine offenen Fragen besprochen.'],
                nextSteps: ['Keine weiteren Schritte vereinbart.']
              },
              actionItems: [],
              transcript: [
                {
                  id: 't-1',
                  speaker: firstParticipantName(c.participants, 'Maximilian Koch'),
                  startTime: 0,
                  endTime: c.duration || 15,
                  text: 'Test Test Test'
                }
              ]
            };
          }
          return normalizeCallTodos(c);
        });
      } catch (e) {
        console.error('Failed to parse saved calls', e);
      }
    }
    return initialCalls.map(normalizeCallTodos);
  });

  useEffect(() => {
    localStorage.setItem('call_summarizer_calls', JSON.stringify(calls));
  }, [calls]);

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
    const reset = initialCalls.map(normalizeCallTodos);
    setCalls(reset);
    localStorage.setItem('call_summarizer_calls', JSON.stringify(reset));
  };

  const [currentView, setCurrentView] = useState<AppView>('home');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedCall = calls.find(c => c.id === selectedCallId);

  const openTodosCount = calls.reduce(
    (acc, c) => acc + c.actionItems.filter(t => !t.completed).length,
    0
  );

  const handleCallCreated = (newCall: CallRecord) => {
    setCalls([normalizeCallTodos(newCall), ...calls]);
    setSelectedCallId(newCall.id);
    setCurrentView('dashboard');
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
        return <DictationHome uiLanguage={uiLanguage} userName={userName} />;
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
        return <ScratchpadView uiLanguage={uiLanguage} />;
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
    <DictationProvider settings={settings} uiLanguage={uiLanguage}>
      <div className="app-layout">
        <Sidebar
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
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
        />

        <main className="main-content">
          {renderMain()}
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

        <DictationBar uiLanguage={uiLanguage} />
      </div>
    </DictationProvider>
  );
};

export default App;
