import React from 'react';
import { MicIcon, FileTextIcon, CheckSquareIcon, SettingsIcon, PlusIcon, SunIcon, MoonIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';

interface NavbarProps {
  currentView: 'dashboard' | 'todos' | 'settings';
  setCurrentView: (view: 'dashboard' | 'todos' | 'settings') => void;
  openNewCallModal: () => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  openTodosCount: number;
  uiLanguage: UiLanguage;
  setUiLanguage: (lang: UiLanguage) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  setCurrentView,
  openNewCallModal,
  theme,
  toggleTheme,
  openTodosCount,
  uiLanguage,
  setUiLanguage
}) => {
  const t = translations[uiLanguage].navbar;

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        <div className="brand-container" onClick={() => setCurrentView('dashboard')}>
          <div className="brand-icon">
            <MicIcon size={20} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="brand-title">CallSummarizer</span>
            <span style={{
              fontSize: '0.65rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              backgroundColor: 'var(--success-light)',
              color: 'var(--success)',
              border: '1px solid var(--success)',
              padding: '0.15rem 0.5rem',
              borderRadius: '12px'
            }}>
              {t.brandSubtitle}
            </span>
          </div>
        </div>

        <div className="nav-links">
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
        </div>

        <div className="nav-actions">
          {/* English / German Toggle */}
          <div className="lang-toggle" title={t.toggleLangTitle}>
            <button
              type="button"
              className={`lang-toggle-btn ${uiLanguage === 'de' ? 'active' : ''}`}
              onClick={() => setUiLanguage('de')}
              title="Deutsch"
            >
              DE
            </button>
            <button
              type="button"
              className={`lang-toggle-btn ${uiLanguage === 'en' ? 'active' : ''}`}
              onClick={() => setUiLanguage('en')}
              title="English"
            >
              EN
            </button>
          </div>

          <button
            className="btn-icon"
            onClick={toggleTheme}
            title={theme === 'dark' ? t.toggleThemeLight : t.toggleThemeDark}
          >
            {theme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
          </button>

          <button className="btn-primary" onClick={openNewCallModal}>
            <PlusIcon size={18} />
            <span>{t.newCall}</span>
          </button>
        </div>
      </div>
    </nav>
  );
};
