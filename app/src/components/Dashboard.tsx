import React, { useEffect, useRef, useState } from 'react';
import { CallRecord } from '../types';
import { SearchIcon, ClockIcon, CheckCircleIcon, TrashIcon } from './Icons';
import { translations, UiLanguage } from '../data/translations';
import { formatCallDuration } from '../services/calls';
import { formatParticipant } from '../services/participants';

interface DashboardProps {
  calls: CallRecord[];
  onSelectCall: (callId: string) => void;
  onDeleteCall: (callId: string, e: React.MouseEvent) => void;
  uiLanguage?: UiLanguage;
}

type StatusFilter = 'all' | 'open' | 'done';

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
  const searchRef = useRef<HTMLInputElement>(null);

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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.recordedCalls}</h1>
          <p>{uiLanguage === 'en' ? 'Meetings, notes, and summaries.' : 'Meetings, Notizen und Zusammenfassungen.'}</p>
        </div>
      </div>
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">
            <span>{t.metricTotalCalls}</span>
            <ClockIcon size={16} />
          </div>
          <div className="metric-value">{totalCalls}</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>{t.metricTotalDuration}</span>
            <ClockIcon size={16} />
          </div>
          <div className="metric-value">
            {totalMinutes} {t.minutes}
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>{t.metricOpenTodos}</span>
            <CheckCircleIcon size={16} />
          </div>
          <div className="metric-value" style={{ color: openTodosCount > 0 ? 'var(--warning)' : 'var(--success)' }}>
            {openTodosCount} / {totalTodos}
          </div>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-box">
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

        <div className="filter-group">
          <select
            value={languageFilter}
            onChange={e => setLanguageFilter(e.target.value as 'all' | 'de' | 'en')}
            aria-label={t.filterAllLanguages}
          >
            <option value="all">{t.filterAllLanguages}</option>
            <option value="de">{t.filterGermanOnly}</option>
            <option value="en">{t.filterEnglishOnly}</option>
          </select>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as StatusFilter)}
            aria-label={t.filterAllStatus}
          >
            <option value="all">{t.filterAllStatus}</option>
            <option value="open">{t.filterOpenTodos}</option>
            <option value="done">{t.filterDoneTodos}</option>
          </select>
        </div>
      </div>

      {filteredCalls.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{t.noCallsFound}</p>
          <p style={{ fontSize: '0.875rem' }}>{t.noCallsHint}</p>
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