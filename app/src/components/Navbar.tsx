import React from 'react';
import { MicIcon, FileTextIcon, CheckSquareIcon, SettingsIcon, PlusIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';

interface NavbarProps {
  currentView: 'dashboard' | 'todos' | 'settings';
  setCurrentView: (view: 'dashboard' | 'todos' | 'settings') => void;
  openNewCallModal: () => void;
  openNewNoteModal: () => void;
  openTodosCount: number;
  uiLanguage: UiLanguage;
  setUiLanguage: (lang: UiLanguage) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  setCurrentView,
  openNewCallModal,
  openNewNoteModal,
  openTodosCount,
  uiLanguage,
  setUiLanguage,
  theme,
  toggleTheme
}) => {
  const t = translations[uiLanguage].navbar;

  const navButtons = (
    <>
      <button
        className={`nav-item ${currentView === 'dashboard' ? 'active' : ''}`}
        onClick={() => setCurrentView('dashboard')}
      >
        <FileTextIcon size={16} />
        <span>{t.dashboard}</span>
      </button>

      <button
        className={`nav-item ${currentView === 'todos' ? 'active' : ''}`}
        onClick={() => setCurrentView('todos')}
      >
        <CheckSquareIcon size={16} />
        <span>{t.todos}</span>
        {openTodosCount > 0 && <span className="badge-count">{openTodosCount}</span>}
      </button>

      <button
        className={`nav-item ${currentView === 'settings' ? 'active' : ''}`}
        onClick={() => setCurrentView('settings')}
      >
        <SettingsIcon size={16} />
        <span>{t.settings}</span>
      </button>
    </>
  );

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        <div className="brand-container" onClick={() => setCurrentView('dashboard')}>
          <div className="brand-icon">
            <MicIcon size={20} />
          </div>
          <span className="brand-title">CallSummarizer</span>
        </div>

        <div className="nav-links nav-links-desktop">
          {navButtons}
        </div>

        <div className="nav-actions">
          <div className="lang-toggle">
            <button
              className={`lang-toggle-btn ${uiLanguage === 'de' ? 'active' : ''}`}
              onClick={() => setUiLanguage('de')}
            >
              DE
            </button>
            <button
              className={`lang-toggle-btn ${uiLanguage === 'en' ? 'active' : ''}`}
              onClick={() => setUiLanguage('en')}
            >
              EN
            </button>
          </div>

          <button
            className="btn-secondary hide-compact"
            style={{ fontSize: '0.75rem', padding: '0.4rem 0.75rem' }}
            onClick={() => setCurrentView('settings')}
            title="Gemini CLI Status"
          >
            Gemini CLI
          </button>

          <button className="btn-icon" onClick={toggleTheme} title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>

          <button className="btn-secondary" onClick={openNewNoteModal} title={t.newNote}>
            <FileTextIcon size={16} />
            <span className="nav-action-label">{t.newNote}</span>
          </button>

          <button className="btn-primary" onClick={openNewCallModal} title={t.newCall}>
            <PlusIcon size={18} />
            <span className="nav-action-label">{t.newCall}</span>
          </button>
        </div>
      </div>

      <div className="nav-links nav-links-mobile" role="navigation" aria-label="Hauptnavigation">
        {navButtons}
      </div>
    </nav>
  );
};
