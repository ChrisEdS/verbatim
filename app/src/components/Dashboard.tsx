import React, { useEffect, useRef, useState } from 'react';
import { CallRecord } from '../types';
import { SearchIcon, ClockIcon, CheckCircleIcon, TrashIcon, ListIcon, GridIcon, FileTextIcon } from './Icons';
import { translations, UiLanguage } from '../data/translations';
import { formatCallDuration } from '../services/calls';
import { formatParticipant, formatParticipantList } from '../services/participants';
import { DASHBOARD_VIEW_KEY, loadJson, saveJson } from '../services/storage';

interface DashboardProps {
  calls: CallRecord[];
  onSelectCall: (callId: string) => void;
  onDeleteCall: (callId: string, e: React.MouseEvent) => void;
  uiLanguage?: UiLanguage;
}

type StatusFilter = 'all' | 'open' | 'done';
type DashboardView = 'grid' | 'list';

function loadDashboardView(): DashboardView {
  return loadJson<string>(DASHBOARD_VIEW_KEY, 'grid') === 'list' ? 'list' : 'grid';
}

export const Dashboard: React.FC<DashboardProps> = ({
  calls,
  onSelectCall,
  onDeleteCall,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage].dashboard;
  const tc = translations[uiLanguage].common;
  const [searchTerm, setSearchTerm] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'de' | 'en'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [view, setView] = useState<DashboardView>(loadDashboardView);
  const searchRef = useRef<HTMLInputElement>(null);

  const setDashboardView = (next: DashboardView) => {
    setView(next);
    try {
      saveJson(DASHBOARD_VIEW_KEY, next);
    } catch {
      /* ignore quota on a tiny preference */
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const totalCalls = calls.length;
  const totalMinutes = Math.round(calls.reduce((acc, c) => acc + c.duration, 0) / 60);
  const openTodosCount = calls.reduce(
    (acc, c) => acc + c.actionItems.filter(todo => !todo.completed).length,
    0
  );
  const totalTodos = calls.reduce((acc, c) => acc + c.actionItems.length, 0);

  const filteredCalls = calls.filter(call => {
    const matchesSearch =
      call.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      call.participants.some(p => formatParticipant(p).toLowerCase().includes(searchTerm.toLowerCase())) ||
      call.summary.executiveSummary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      Boolean(call.notes && call.notes.toLowerCase().includes(searchTerm.toLowerCase())) ||
      Boolean(call.summary.technicalSummary && call.summary.technicalSummary.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesLang = languageFilter === 'all' || call.language === languageFilter;
    const pending = call.actionItems.filter(todo => !todo.completed).length;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'open' && pending > 0) ||
      (statusFilter === 'done' && pending === 0 && call.actionItems.length > 0);

    return matchesSearch && matchesLang && matchesStatus;
  });

  const callStatus = (call: CallRecord) => {
    const total = call.actionItems.length;
    const pending = call.actionItems.filter(todo => !todo.completed).length;
    if (total === 0) return { label: t.statusNone, className: 'badge badge-muted' };
    if (pending > 0) return { label: t.statusOpen, className: 'badge badge-orange' };
    return { label: t.statusDone, className: 'badge badge-green' };
  };

  return (
    <div>
      <div className="page-header page-header-with-search">
        <div>
          <h1>{t.recordedCalls}</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="search-box search-pill">
          <SearchIcon size={16} />
          <input
            ref={searchRef}
            id="dashboard-search"
            type="search"
            placeholder={t.searchPlaceholder}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            aria-label={t.searchPlaceholder}
          />
        </div>
      </div>
      <div className="metrics-grid">
        <div className="metric-card metric-card-featured">
          <div className="metric-icon">
            <FileTextIcon size={16} />
          </div>
          <div className="metric-label">{t.metricTotalCalls}</div>
          <div className="metric-value">{totalCalls}</div>
        </div>

        <div className="metric-card">
          <div className="metric-icon">
            <ClockIcon size={16} />
          </div>
          <div className="metric-label">{t.metricTotalDuration}</div>
          <div className="metric-value">
            {totalMinutes} {t.minutes}
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-icon">
            <CheckCircleIcon size={16} />
          </div>
          <div className="metric-label">{t.metricOpenTodos}</div>
          <div className="metric-value" style={{ color: openTodosCount > 0 ? 'var(--warning)' : 'var(--success)' }}>
            {openTodosCount} / {totalTodos}
          </div>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-chips">
          <button
            type="button"
            className={`filter-chip ${languageFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setLanguageFilter('all')}
            aria-pressed={languageFilter === 'all'}
          >
            {t.filterAllLanguages}
          </button>
          <button
            type="button"
            className={`filter-chip ${languageFilter === 'de' ? 'is-active' : ''}`}
            onClick={() => setLanguageFilter('de')}
            aria-pressed={languageFilter === 'de'}
          >
            {t.filterGermanOnly}
          </button>
          <button
            type="button"
            className={`filter-chip ${languageFilter === 'en' ? 'is-active' : ''}`}
            onClick={() => setLanguageFilter('en')}
            aria-pressed={languageFilter === 'en'}
          >
            {t.filterEnglishOnly}
          </button>
          <button
            type="button"
            className={`filter-chip ${statusFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setStatusFilter('all')}
            aria-pressed={statusFilter === 'all'}
          >
            {t.filterAllStatus}
          </button>
          <button
            type="button"
            className={`filter-chip ${statusFilter === 'open' ? 'is-active' : ''}`}
            onClick={() => setStatusFilter('open')}
            aria-pressed={statusFilter === 'open'}
          >
            {t.filterOpenTodos}
          </button>
          <button
            type="button"
            className={`filter-chip ${statusFilter === 'done' ? 'is-active' : ''}`}
            onClick={() => setStatusFilter('done')}
            aria-pressed={statusFilter === 'done'}
          >
            {t.filterDoneTodos}
          </button>
        </div>

        <div className="calls-view-toggle" role="group" aria-label={t.viewToggle}>
          <button
            type="button"
            className={view === 'grid' ? 'is-active' : ''}
            onClick={() => setDashboardView('grid')}
            aria-pressed={view === 'grid'}
            aria-label={t.viewCardsAria}
            title={t.viewCards}
          >
            <GridIcon size={16} />
            <span>{t.viewCards}</span>
          </button>
          <button
            type="button"
            className={view === 'list' ? 'is-active' : ''}
            onClick={() => setDashboardView('list')}
            aria-pressed={view === 'list'}
            aria-label={t.viewListAria}
            title={t.viewList}
          >
            <ListIcon size={16} />
            <span>{t.viewList}</span>
          </button>
        </div>
      </div>

      {filteredCalls.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{t.noCallsFound}</p>
          <p style={{ fontSize: '0.875rem' }}>{t.noCallsHint}</p>
        </div>
      ) : view === 'list' ? (
        <div className="calls-list" role="list" aria-label={t.recordedCalls}>
          {filteredCalls.map(call => {
            const pendingTodos = call.actionItems.filter(todo => !todo.completed).length;
            const people = formatParticipantList(call.participants);
            const status = callStatus(call);

            return (
              <div key={call.id} className="call-list-row" role="listitem">
                <button
                  type="button"
                  className="call-list-main"
                  onClick={() => onSelectCall(call.id)}
                  aria-label={`${t.openCall}: ${call.title}`}
                >
                  <div className="call-list-title">
                    <span>{call.title}</span>
                    {call.isSample && (
                      <span className="badge badge-muted">{tc.sampleBadge}</span>
                    )}
                  </div>
                  <span className="call-list-datetime">
                    <span className="call-list-meta">{call.date}</span>
                    <span className="call-list-meta">{formatCallDuration(call)}</span>
                  </span>
                  <span className="call-list-people" title={people || undefined}>
                    {people || '—'}
                  </span>
                  <span className="call-list-todos">
                    {pendingTodos} {t.todosCount}
                  </span>
                  <span className={`call-list-status ${status.className}`}>{status.label}</span>
                </button>
                <button
                  type="button"
                  className="btn-icon call-delete-btn"
                  title={t.deleteCall}
                  aria-label={t.deleteCall}
                  onClick={e => onDeleteCall(call.id, e)}
                >
                  <TrashIcon size={14} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="calls-grid">
          {filteredCalls.map(call => {
            const pendingTodos = call.actionItems.filter(todo => !todo.completed).length;

            return (
              <button
                key={call.id}
                type="button"
                className="call-card call-card-button"
                onClick={() => onSelectCall(call.id)}
              >
                <div>
                  <div className="call-card-header">
                    <div className="call-meta">
                      <span>
                        {call.date} • {formatCallDuration(call)}
                      </span>
                      {call.isSample && (
                        <span className="badge badge-muted" style={{ padding: '0.1rem 0.3rem', fontSize: '0.65rem' }}>
                          {tc.sampleBadge}
                        </span>
                      )}
                      <span className="badge badge-blue" style={{ padding: '0.1rem 0.3rem', fontSize: '0.65rem' }}>
                        {call.language.toUpperCase()}
                      </span>
                    </div>

                    <h3 className="call-card-title">{call.title}</h3>
                  </div>

                  <p className="call-card-summary">{call.summary.executiveSummary}</p>
                </div>

                <div className="call-card-footer">
                  <div className="participants-avatars">
                    {call.participants.map((p, idx) => (
                      <span key={idx} className="avatar-pill" title={formatParticipant(p)}>
                        {p.name.split(' ')[0]}
                      </span>
                    ))}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {pendingTodos} {t.todosCount}
                    </span>

                    <button
                      type="button"
                      className="btn-icon call-delete-btn"
                      title={t.deleteCall}
                      aria-label={t.deleteCall}
                      onClick={e => onDeleteCall(call.id, e)}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
