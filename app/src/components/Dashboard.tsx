import React, { useState } from 'react';
import { CallRecord } from '../types';
import { SearchIcon, CalendarIcon, UsersIcon, ClockIcon, CheckCircleIcon, SparklesIcon, TrashIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';

interface DashboardProps {
  calls: CallRecord[];
  onSelectCall: (callId: string) => void;
  onDeleteCall: (callId: string, e: React.MouseEvent) => void;
  uiLanguage?: UiLanguage;
}

export const Dashboard: React.FC<DashboardProps> = ({
  calls,
  onSelectCall,
  onDeleteCall,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage].dashboard;
  const [searchTerm, setSearchTerm] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'de' | 'en'>('all');

  // Metrics
  const totalCalls = calls.length;
  const totalMinutes = Math.round(calls.reduce((acc, c) => acc + c.duration, 0) / 60);
  const openTodosCount = calls.reduce(
    (acc, c) => acc + c.actionItems.filter(t => !t.completed).length,
    0
  );

  // Filtered calls
  const filteredCalls = calls.filter(call => {
    const matchesSearch =
      call.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      call.participants.some(p => p.toLowerCase().includes(searchTerm.toLowerCase())) ||
      call.summary.executiveSummary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      Boolean(call.summary.technicalSummary && call.summary.technicalSummary.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesLang = languageFilter === 'all' || call.language === languageFilter;

    return matchesSearch && matchesLang;
  });

  return (
    <div>
      {/* Metrics Row */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">
            <span>{t.recordedCalls}</span>
            <ClockIcon size={16} />
          </div>
          <div className="metric-value">{totalCalls}</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>{t.openTodos}</span>
            <CheckCircleIcon size={16} />
          </div>
          <div className="metric-value" style={{ color: openTodosCount > 0 ? 'var(--warning)' : 'var(--success)' }}>
            {openTodosCount}
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>{t.savedTime}</span>
            <SparklesIcon size={16} />
          </div>
          <div className="metric-value">~{totalMinutes * 3} {t.minutes}</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="filter-bar">
        <div className="search-box">
          <SearchIcon size={16} />
          <input
            type="text"
            placeholder={t.searchPlaceholder}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <select
            value={languageFilter}
            onChange={e => setLanguageFilter(e.target.value as any)}
          >
            <option value="all">{t.filterAllLanguages}</option>
            <option value="de">{t.filterGermanOnly}</option>
            <option value="en">{t.filterEnglishOnly}</option>
          </select>
        </div>
      </div>

      {/* Calls Grid */}
      {filteredCalls.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{t.noCallsFound}</p>
          <p style={{ fontSize: '0.875rem' }}>{t.noCallsHint}</p>
        </div>
      ) : (
        <div className="calls-grid">
          {filteredCalls.map(call => {
            const pendingTodos = call.actionItems.filter(t => !t.completed).length;

            return (
              <div
                key={call.id}
                className="call-card"
                onClick={() => onSelectCall(call.id)}
              >
                <div>
                  <div className="call-card-header">
                    <div className="call-meta">
                      <span className="badge badge-blue">
                        {call.language.toUpperCase()}
                      </span>
                      <span>
                        <CalendarIcon size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                        {call.date}
                      </span>
                      <span>
                        <ClockIcon size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                        {call.audioDurationFormatted || `${Math.floor(call.duration / 60)}m`}
                      </span>
                    </div>

                    <h3 className="call-card-title">{call.title}</h3>
                  </div>

                  <p className="call-card-summary">{call.summary.executiveSummary}</p>
                </div>

                <div className="call-card-footer">
                  <div className="participants-avatars">
                    {call.participants.slice(0, 2).map((p, idx) => (
                      <span key={idx} className="avatar-pill">
                        {p.split(' ')[0]}
                      </span>
                    ))}
                    {call.participants.length > 2 && (
                      <span className="avatar-pill">+{call.participants.length - 2}</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span className={`badge ${pendingTodos > 0 ? 'badge-orange' : 'badge-green'}`}>
                      {pendingTodos} {t.todosCount}
                    </span>

                    <button
                      className="btn-icon"
                      style={{ width: 28, height: 28 }}
                      title={t.deleteCall}
                      onClick={(e) => onDeleteCall(call.id, e)}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
