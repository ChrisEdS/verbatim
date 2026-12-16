import React, { useState } from 'react';
import { CallRecord } from '../types';
import { SearchIcon, ClockIcon, CheckCircleIcon, SparklesIcon, TrashIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';
import { formatParticipant } from '../services/participants';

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
      call.participants.some(p => formatParticipant(p).toLowerCase().includes(searchTerm.toLowerCase())) ||
      call.summary.executiveSummary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      Boolean(call.notes && call.notes.toLowerCase().includes(searchTerm.toLowerCase())) ||
      Boolean(call.summary.technicalSummary && call.summary.technicalSummary.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesLang = languageFilter === 'all' || call.language === languageFilter;

    return matchesSearch && matchesLang;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{t.recordedCalls}</h1>
          <p>{uiLanguage === 'en' ? 'Meetings, notes, and summaries.' : 'Meetings, Notizen und Zusammenfassungen.'}</p>
        </div>
      </div>
      {/* Metrics Row */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">
            <span>Erfasste Calls gesamt</span>
            <ClockIcon size={16} />
          </div>
          <div className="metric-value">{totalCalls}</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>Gesamte Call-Dauer</span>
            <ClockIcon size={16} />
          </div>
          <div className="metric-value">{totalMinutes} min</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>Offene Action Items</span>
            <CheckCircleIcon size={16} />
          </div>
          <div className="metric-value" style={{ color: openTodosCount > 0 ? 'var(--warning)' : 'var(--success)' }}>
            {openTodosCount} / {calls.reduce((acc, c) => acc + c.actionItems.length, 0)}
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">
            <span>KI-Modell & Provider</span>
            <SparklesIcon size={16} />
          </div>
          <div className="metric-value" style={{ fontSize: '1.1rem' }}>Gemini 1.5 Pro</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="filter-bar">
        <div className="search-box">
          <SearchIcon size={16} />
          <input
            type="text"
            placeholder="Calls nach Titel, Teilnehmern oder Inhalten durchsuchen... (⌘K)"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <select
            value={languageFilter}
            onChange={e => setLanguageFilter(e.target.value as any)}
          >
            <option value="all">Alle Sprachen</option>
            <option value="de">Nur Deutsch</option>
            <option value="en">Nur Englisch</option>
          </select>
          <select defaultValue="all">
            <option value="all">Alle Status</option>
            <option value="open">Offene To-Dos</option>
            <option value="done">Erledigt</option>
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
                      <span>{call.date} • 02:00</span>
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
                      {pendingTodos} To-Dos
                    </span>

                    <button
                      className="btn-icon"
                      style={{ width: 24, height: 24, border: 'none', background: 'transparent' }}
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
