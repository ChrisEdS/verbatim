import React from 'react';
import { AppView, UiLanguage } from '../types';
import { translations } from '../data/translations';
import {
  BookIcon,
  CheckSquareIcon,
  FileTextIcon,
  HomeIcon,
  MenuIcon,
  PlusIcon,
  ScissorsIcon,
  SettingsIcon,
  SunIcon,
  MoonIcon,
  TypeIcon,
  WandIcon,
  EraserIcon,
  PromptStudioIcon,
  XIcon,
  VerbatimMark
} from './Icons';

interface SidebarProps {
  currentView: AppView;
  setCurrentView: (view: AppView) => void;
  openNewCallModal: () => void;
  openNewNoteModal: () => void;
  openTodosCount: number;
  uiLanguage: UiLanguage;
  setUiLanguage: (lang: UiLanguage) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  setCurrentView,
  openNewCallModal,
  openNewNoteModal,
  openTodosCount,
  uiLanguage,
  setUiLanguage,
  theme,
  toggleTheme,
  mobileOpen,
  setMobileOpen
}) => {
  const t = translations[uiLanguage].navbar;

  const go = (view: AppView) => {
    setCurrentView(view);
    setMobileOpen(false);
  };

  const items: Array<{ view: AppView; label: string; icon: React.ReactNode; badge?: number }> = [
    { view: 'home', label: t.home, icon: <HomeIcon size={16} /> },
    { view: 'dashboard', label: t.dashboard, icon: <FileTextIcon size={16} /> },
    { view: 'todos', label: t.todos, icon: <CheckSquareIcon size={16} />, badge: openTodosCount },
    { view: 'dictionary', label: t.dictionary, icon: <BookIcon size={16} /> },
    { view: 'snippets', label: t.snippets, icon: <ScissorsIcon size={16} /> },
    { view: 'style', label: t.style, icon: <TypeIcon size={16} /> },
    { view: 'scratchpad', label: t.scratchpad, icon: <WandIcon size={16} /> },
    { view: 'aiStyle', label: t.aiStyle, icon: <EraserIcon size={16} /> },
    { view: 'promptStudio', label: t.promptStudio, icon: <PromptStudioIcon size={16} /> },
    { view: 'settings', label: t.settings, icon: <SettingsIcon size={16} /> }
  ];

  const navButtons = items.map(item => (
    <button
      key={item.view}
      className={`nav-item ${currentView === item.view ? 'active' : ''}`}
      onClick={() => go(item.view)}
    >
      {item.icon}
      <span>{item.label}</span>
      {item.badge ? <span className="badge-count">{item.badge}</span> : null}
    </button>
  ));

  const mobileItems = items.filter(item =>
    item.view === 'home' || item.view === 'dashboard' || item.view === 'todos' || item.view === 'settings'
  );

  return (
    <>
      <div className="mobile-topbar">
        <button className="btn-icon" onClick={() => setMobileOpen(true)} title={t.openMenu} style={{ borderColor: 'rgba(229,229,229,0.18)', color: '#fff' }}>
          <MenuIcon size={18} />
        </button>
        <div className="brand-container" onClick={() => go('home')} style={{ padding: 0 }}>
          <div className="brand-icon">
            <VerbatimMark size={16} />
          </div>
          <span className="brand-title">Verbatim</span>
        </div>
        <button className="btn-icon" onClick={openNewCallModal} title={t.newCall} style={{ borderColor: 'rgba(229,229,229,0.18)', color: '#fff' }}>
          <PlusIcon size={16} />
        </button>
      </div>

      {mobileOpen && <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />}

      <nav className={`navbar ${mobileOpen ? 'open' : ''}`}>
        <div className="navbar-inner">
          <div className="brand-container" onClick={() => go('home')}>
            <div className="brand-icon">
              <VerbatimMark size={18} />
            </div>
            <span className="brand-title">Verbatim</span>
            <button
              className="btn-icon hide-on-desktop"
              onClick={() => setMobileOpen(false)}
              title={t.closeMenu}
              style={{ marginLeft: 'auto', width: 28, height: 28, color: '#fff', borderColor: 'rgba(229,229,229,0.18)' }}
            >
              <XIcon size={14} />
            </button>
          </div>

          <div className="nav-actions nav-create">
            <button className="btn-primary" onClick={openNewCallModal} title={t.newCall}>
              <PlusIcon size={16} />
              <span>{t.newCall}</span>
            </button>
            <button className="btn-secondary" onClick={openNewNoteModal} title={t.newNote}>
              <FileTextIcon size={16} />
              <span>{t.newNote}</span>
            </button>
          </div>

          <div className="nav-links nav-links-desktop">
            {navButtons}
          </div>

          <div className="nav-actions nav-footer">
            <div className="lang-toggle">
              <button
                type="button"
                className={`lang-toggle-btn ${uiLanguage === 'de' ? 'active' : ''}`}
                onClick={() => setUiLanguage('de')}
              >
                DE
              </button>
              <button
                type="button"
                className={`lang-toggle-btn ${uiLanguage === 'en' ? 'active' : ''}`}
                onClick={() => setUiLanguage('en')}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              title={theme === 'dark' ? t.toggleThemeLight : t.toggleThemeDark}
              aria-label={theme === 'dark' ? t.toggleThemeLight : t.toggleThemeDark}
            >
              {theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
            </button>
          </div>
        </div>
      </nav>

      <div className="nav-links nav-links-mobile" role="navigation" aria-label="Hauptnavigation">
        {mobileItems.map(item => (
          <button
            key={item.view}
            className={`nav-item ${currentView === item.view ? 'active' : ''}`}
            onClick={() => go(item.view)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge ? <span className="badge-count">{item.badge}</span> : null}
          </button>
        ))}
      </div>
    </>
  );
};
