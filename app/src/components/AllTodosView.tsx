import React, { useState } from 'react';
import { CallRecord } from '../types';
import { CheckSquareIcon, SearchIcon, FilterIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';

interface AllTodosViewProps {
  calls: CallRecord[];
  onToggleTodo: (callId: string, todoId: string) => void;
  onSelectCall: (callId: string) => void;
  uiLanguage?: UiLanguage;
}

export const AllTodosView: React.FC<AllTodosViewProps> = ({
  calls,
  onToggleTodo,
  onSelectCall,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage].todos;
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'completed'>('open');

  // Flatten all todos with their parent call info
  const allTodos = calls.flatMap(call =>
    call.actionItems.map(item => ({
      ...item,
      callId: call.id,
      callTitle: call.title,
      callDate: call.date
    }))
  );

  const assignees = Array.from(new Set(allTodos.map(t => t.assignee)));

  const filteredTodos = allTodos.filter(todo => {
    const matchesSearch =
      todo.task.toLowerCase().includes(searchTerm.toLowerCase()) ||
      todo.callTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      todo.assignee.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesAssignee = filterAssignee === 'all' || todo.assignee === filterAssignee;

    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'open' && !todo.completed) ||
      (filterStatus === 'completed' && todo.completed);

    return matchesSearch && matchesAssignee && matchesStatus;
  });

  const totalOpen = allTodos.filter(t => !t.completed).length;

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 700, marginBottom: '0.5rem' }}>
          {t.title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {t.subtitle(totalOpen)}
        </p>
      </div>

      {/* Filter bar */}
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
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as any)}
          >
            <option value="open">{t.filterOnlyOpen}</option>
            <option value="completed">{t.filterOnlyCompleted}</option>
            <option value="all">{t.filterAll}</option>
          </select>

          <select
            value={filterAssignee}
            onChange={e => setFilterAssignee(e.target.value)}
          >
            <option value="all">{t.filterAllPeople}</option>
            {assignees.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="section-card" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="todos-table">
          <thead>
            <tr>
              <th style={{ width: 44, paddingLeft: '1.25rem' }}>{t.colStatus}</th>
              <th>{t.colTask}</th>
              <th>{t.colCall}</th>
              <th>{t.colAssignee}</th>
              <th>{t.colDueDate}</th>
              <th>{t.colPriority}</th>
            </tr>
          </thead>
          <tbody>
            {filteredTodos.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                  {t.noTodos}
                </td>
              </tr>
            ) : (
              filteredTodos.map(todo => (
                <tr key={`${todo.callId}-${todo.id}`} className="todo-row">
                  <td style={{ paddingLeft: '1.25rem' }}>
                    <input
                      type="checkbox"
                      checked={todo.completed}
                      onChange={() => onToggleTodo(todo.callId, todo.id)}
                      style={{ cursor: 'pointer', width: 16, height: 16 }}
                    />
                  </td>
                  <td className={`todo-task ${todo.completed ? 'completed' : ''}`}>
                    {todo.task}
                  </td>
                  <td>
                    <button
                      onClick={() => onSelectCall(todo.callId)}
                      style={{
                        color: 'var(--accent)',
                        fontWeight: 500,
                        textAlign: 'left',
                        cursor: 'pointer',
                        padding: 0
                      }}
                      title={t.jumpToCall}
                    >
                      {todo.callTitle}
                    </button>
                  </td>
                  <td>
                    <span className="avatar-pill">{todo.assignee}</span>
                  </td>
                  <td>{todo.dueDate}</td>
                  <td>
                    <span className={`badge ${
                      todo.priority === 'Hoch'
                        ? 'badge-red'
                        : todo.priority === 'Mittel'
                        ? 'badge-orange'
                        : 'badge-blue'
                    }`}>
                      {todo.priority === 'Hoch' ? t.high : todo.priority === 'Mittel' ? t.medium : t.low}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
